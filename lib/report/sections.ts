import 'server-only';
// Loads one report section at a time. Each source fails on its own, never blocking the others, and every section
// records who supplied it, through which endpoint, when, and for which location.
import { unstable_cache } from 'next/cache';
import { GROUPS, LANGS, SUFFIX_MODS } from '../shared';
import { INDIA, hasDataForSEO, locationFor } from '../dataforseo';
import { generateJson, hasAI, llmInfo, LlmError } from '../llm';
import {
  adsMetrics, amazonKeywords, amazonProducts, appliedLocation, autocompleteSuggestions, clean, idea, intentMap, ruleIntent, serpParts,
} from './map';
import type { AiPrompt, Intent4, KeywordIdea, ModGroup, ReportQuery, Section, SectionKind, SeedMetrics } from './types';

const API = 'https://api.dataforseo.com/v3';
const CACHE_SECONDS = 7 * 24 * 3600;

export class DfsError extends Error {
  constructor(message: string, public kind: 'not_connected' | 'account' | 'funds' | 'rate_limited' | 'location' | 'failed') { super(message); }
}

/** One DataForSEO Live task. Returns the task's first result object (or the result array for Ads). */
async function dfs(path: string, task: Record<string, unknown>): Promise<any> { // eslint-disable-line @typescript-eslint/no-explicit-any
  if (!hasDataForSEO()) throw new DfsError('No search-data provider is connected.', 'not_connected');
  const auth = Buffer.from(`${process.env.DATAFORSEO_LOGIN}:${process.env.DATAFORSEO_PASSWORD}`).toString('base64');
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 60000);
  let res: Response;
  try {
    res = await fetch(API + path, { method: 'POST', headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' }, body: JSON.stringify([task]), cache: 'no-store', signal: ctrl.signal });
  } catch {
    throw new DfsError('The data provider did not answer in time.', 'failed');
  } finally { clearTimeout(t); }
  if (res.status === 429) throw new DfsError('The data provider is limiting requests. Try again in a minute.', 'rate_limited');
  const j = await res.json().catch(() => null);
  const top = j?.status_code;
  const tk = j?.tasks?.[0];
  const code: number = top !== 20000 ? top : tk?.status_code;
  if (code === 20000) return tk?.result ?? null;
  const msg = String((top !== 20000 ? j?.status_message : tk?.status_message) || '');
  console.error('DataForSEO', path, code, msg);
  if (code >= 40100 && code < 40200) throw new DfsError('The search-data account is not active yet.', 'account');
  if (code >= 40200 && code < 40300) throw new DfsError('The search-data account has run out of credit.', 'funds');
  if (code === 40202 || code === 42900) throw new DfsError('The data provider is limiting requests. Try again in a minute.', 'rate_limited');
  if (/location|language/i.test(msg)) throw new DfsError('This source does not offer data for the chosen place or language.', 'location');
  throw new DfsError('The data provider returned an error.', 'failed');
}

async function pool<T, R>(items: T[], size: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (i < items.length) { const n = i++; out[n] = await fn(items[n]); }
  }));
  return out;
}

const langCode = (label: string) => (LANGS.find((l) => l.label === label) || LANGS[0]).code;
const okForAds = (q: string) => q.length <= 80 && q.split(/\s+/).length <= 10 && !/[!@%,*=^~`|\\{}<>[\]]/.test(q);
const contains = (s: string, q: string) => s.includes(q.split(' ')[0]);

function base(kind: SectionKind, q: ReportQuery, provider: string | null, method: string | null): Section {
  return { kind, status: 'ok', ideas: [], products: [], prompts: [], provider, method, fetchedAt: new Date().toISOString(), locationRequested: q.region, locationApplied: null };
}

/** Autocomplete seeds for a modifier, following the order Indians type them (“upsc kya hai”, “what is upsc”). */
function seedFor(q: string, g: ModGroup, m: string) {
  if (g === 'questions' && !SUFFIX_MODS.has(m)) return `${m} ${q}`;
  return `${q} ${m}`;
}

// ---------- Google: autocomplete modifiers + Google Ads metrics + intent ----------
async function google(q: ReportQuery): Promise<Section> {
  const s = base('google', q, 'DataForSEO', 'Google Autocomplete (live) · Google Ads search volume · Labs search intent');
  const lang = langCode(q.lang);
  type Job = { g: ModGroup; m: string };
  const jobs: Job[] = [];
  for (const g of ['questions', 'prepositions', 'comparisons'] as const) for (const m of GROUPS[g].mods) jobs.push({ g, m });
  jobs.push({ g: 'related', m: 'related' });

  let applied: string | null = null;
  let locFallback = false;
  const run = async (j: Job) => {
    const keyword = j.g === 'related' ? q.q : seedFor(q.q, j.g, j.m);
    const task = { keyword, language_code: lang };
    try {
      const r = await dfs('/serp/google/autocomplete/live/advanced', { ...task, ...locationFor(q.region) });
      applied ||= appliedLocation(r?.[0], q.region);
      return autocompleteSuggestions(r?.[0]);
    } catch (e) {
      if (!(e instanceof DfsError) || e.kind !== 'location' || q.region === 'All India') throw e;
      locFallback = true;
      const r = await dfs('/serp/google/autocomplete/live/advanced', { ...task, location_code: INDIA });
      return autocompleteSuggestions(r?.[0]);
    }
  };
  // The first call runs alone so an account problem costs one request, not thirty.
  const first = await run(jobs[0]);
  const rest = await pool(jobs.slice(1), 8, (j) => run(j).catch((e) => { if (e instanceof DfsError && (e.kind === 'account' || e.kind === 'funds')) throw e; return [] as string[]; }));
  const lists = [first, ...rest];

  const seen = new Set<string>([clean(q.q)]);
  jobs.forEach((j, i) => {
    for (const text of lists[i].filter((t) => contains(t, q.q)).slice(0, 8)) {
      if (seen.has(text)) continue;
      seen.add(text);
      s.ideas.push(idea(text, 'google', j.g, j.m));
    }
  });
  s.locationApplied = locFallback ? 'India (the chosen place had no data)' : applied;

  // Google Ads volume, CPC and competition for the seed and every suggestion, in one request.
  const usd = +(process.env.USD_TO_INR || 88);
  const kws = [q.q, ...s.ideas.map((i) => i.text)].filter(okForAds).slice(0, 1000);
  let seed: SeedMetrics | null = null;
  try {
    let rows;
    try { rows = await dfs('/keywords_data/google_ads/search_volume/live', { keywords: kws, language_code: lang, ...locationFor(q.region) }); }
    catch (e) { if (e instanceof DfsError && e.kind === 'location') rows = await dfs('/keywords_data/google_ads/search_volume/live', { keywords: kws, language_code: lang, location_code: INDIA }); else throw e; }
    const m = adsMetrics(rows, usd);
    s.ideas = s.ideas.map((i) => {
      const x = m.get(i.text);
      return x ? { ...i, volume: x.volume, volumeSource: x.volume === null ? null : 'google_ads', cpcInr: x.cpcInr, cpcUsd: x.cpcUsd, competition: x.competition } : i;
    });
    const sm = m.get(clean(q.q));
    seed = { keyword: q.q, volume: sm?.volume ?? null, cpcInr: sm?.cpcInr ?? null, cpcUsd: sm?.cpcUsd ?? null, competition: sm?.competition ?? null, competitionLevel: sm?.level ?? null, trend: sm?.trend ?? [] };
  } catch (e) {
    console.error('ads metrics failed', e);
    s.message = 'Search volumes could not be loaded, so they show as “–”.';
  }
  s.seed = seed;

  // Search intent for every idea, one request; wording rules only when the service does not answer.
  try {
    const items = await dfs('/dataforseo_labs/google/search_intent/live', { keywords: s.ideas.map((i) => i.text).slice(0, 1000) });
    const im = intentMap(items?.[0]?.items);
    s.ideas = s.ideas.map((i) => (im.has(i.text) ? { ...i, intent: im.get(i.text)!, intentSource: 'dataforseo' } : { ...i, intent: ruleIntent(i.text), intentSource: 'rules' }));
  } catch {
    s.ideas = s.ideas.map((i) => ({ ...i, intent: ruleIntent(i.text), intentSource: 'rules' }));
  }
  s.ideas.sort((a, b) => (b.volume ?? -1) - (a.volume ?? -1));
  if (!s.ideas.length) s.status = 'empty';
  return s;
}

// ---------- Google results page: People also ask, related searches, product cards ----------
async function serp(q: ReportQuery): Promise<Section> {
  const s = base('serp', q, 'DataForSEO', 'Google Organic results page (live, top 10)');
  const r = await dfs('/serp/google/organic/live/advanced', { keyword: q.q, language_code: langCode(q.lang), ...locationFor(q.region), depth: 10, people_also_ask_click_depth: 1 })
    .catch((e) => { if (e instanceof DfsError && e.kind === 'location' && q.region !== 'All India') return dfs('/serp/google/organic/live/advanced', { keyword: q.q, language_code: langCode(q.lang), location_code: INDIA, depth: 10 }); throw e; });
  const res = r?.[0];
  const p = serpParts(res, 'google');
  s.ideas = [...p.paa, ...p.related].map((i) => ({ ...i, intent: ruleIntent(i.text), intentSource: 'rules' as const }));
  s.products = p.products.slice(0, 10);
  s.locationApplied = appliedLocation(res, q.region);
  if (!s.ideas.length && !s.products.length) s.status = 'empty';
  return s;
}

// ---------- Bing results page ----------
async function bing(q: ReportQuery): Promise<Section> {
  const s = base('bing', q, 'DataForSEO', 'Bing Organic results page (live, top 10)');
  const r = await dfs('/serp/bing/organic/live/advanced', { keyword: q.q, language_code: 'en', location_code: INDIA, depth: 10 });
  const res = r?.[0];
  const p = serpParts(res, 'bing');
  s.ideas = [...p.paa, ...p.related].map((i) => ({ ...i, intent: ruleIntent(i.text), intentSource: 'rules' as const }));
  s.locationApplied = appliedLocation(res, 'India');
  if (!s.ideas.length) s.status = 'empty';
  return s;
}

// ---------- YouTube autocomplete ----------
const YT_MODS: { g: ModGroup; m: string }[] = [
  { g: 'related', m: 'related' }, { g: 'questions', m: 'how' }, { g: 'questions', m: 'what' }, { g: 'questions', m: 'kaise' },
  { g: 'prepositions', m: 'for' }, { g: 'comparisons', m: 'vs' },
];
async function youtube(q: ReportQuery): Promise<Section> {
  const s = base('youtube', q, 'DataForSEO', 'Google Autocomplete with the YouTube client (live)');
  const lang = langCode(q.lang);
  const first = await dfs('/serp/google/autocomplete/live/advanced', { keyword: q.q, language_code: lang, location_code: INDIA, client: 'youtube' });
  const rest = await pool(YT_MODS.slice(1), 5, (j) =>
    dfs('/serp/google/autocomplete/live/advanced', { keyword: seedFor(q.q, j.g, j.m), language_code: lang, location_code: INDIA, client: 'youtube' }).catch(() => null));
  const lists = [first, ...rest].map((r) => autocompleteSuggestions(r?.[0]));
  const seen = new Set<string>([clean(q.q)]);
  YT_MODS.forEach((j, i) => {
    for (const text of lists[i].filter((t) => contains(t, q.q)).slice(0, 8)) {
      if (seen.has(text)) continue;
      seen.add(text);
      s.ideas.push(idea(text, 'youtube', j.g, j.m, { intent: ruleIntent(text), intentSource: 'rules' }));
    }
  });
  s.locationApplied = appliedLocation(first?.[0], 'India');
  if (!s.ideas.length) s.status = 'empty';
  return s;
}

// ---------- Amazon: keywords (Labs) and products (Merchant) ----------
async function amazon(q: ReportQuery): Promise<Section> {
  const s = base('amazon', q, 'DataForSEO', 'Labs Amazon related keywords · Merchant Amazon products (live)');
  const [kw, pr] = await Promise.allSettled([
    dfs('/dataforseo_labs/amazon/related_keywords/live', { keyword: q.q.toLowerCase(), location_code: INDIA, language_code: 'en', depth: 1, include_seed_keyword: true, limit: 60 }),
    dfs('/merchant/amazon/products/live/advanced', { keyword: q.q, location_code: INDIA, language_code: 'en_IN', depth: 20 }),
  ]);
  for (const x of [kw, pr]) if (x.status === 'rejected' && x.reason instanceof DfsError && (x.reason.kind === 'account' || x.reason.kind === 'funds' || x.reason.kind === 'not_connected')) throw x.reason;
  if (kw.status === 'fulfilled') s.ideas = amazonKeywords(kw.value?.[0]?.items).map((i) => ({ ...i, intent: ruleIntent(i.text), intentSource: 'rules' as const }));
  if (pr.status === 'fulfilled') s.products = amazonProducts(pr.value?.[0]).slice(0, 10);
  const missing = [kw.status === 'rejected' ? 'keywords' : null, pr.status === 'rejected' ? 'products' : null].filter(Boolean);
  if (missing.length === 2) throw new DfsError('Amazon data is not offered for India by our provider yet.', 'location');
  if (missing.length) s.message = `Amazon ${missing[0]} are not available for India yet.`;
  s.locationApplied = 'India';
  if (!s.ideas.length && !s.products.length) s.status = 'empty';
  return s;
}

// ---------- AI Models: example prompts written by Gemini ----------
const PROMPT_SCHEMA = {
  type: 'object',
  properties: {
    prompts: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          text: { type: 'string' },
          intents: { type: 'array', items: { type: 'string', enum: ['informational', 'commercial', 'navigational', 'transactional'] } },
          angle: { type: 'string' },
        },
        required: ['text', 'intents'],
      },
    },
  },
  required: ['prompts'],
};

async function ai(q: ReportQuery): Promise<Section> {
  const info = llmInfo();
  const s = base('ai', q, info ? (info.provider === 'gemini' ? 'Google Gemini' : 'Anthropic Claude') : null, info ? `${info.model} · generated examples` : null);
  if (!info) throw new LlmError('No AI model is connected.', 'not_configured');
  const place = q.region === 'All India' ? 'India' : `${q.region}, India`;
  const { data } = await generateJson(
    `People in ${place} now ask AI assistants (ChatGPT, Gemini, Perplexity) full questions instead of typing short searches.
Write 24 realistic prompts that a person in ${place} might type into an AI assistant about: "${q.q}".
Mix: students researching a project, shoppers comparing options and prices in rupees, people looking for a specific brand or website, and people who want to buy now.
Use natural Indian English; include 3 in Hinglish. Each prompt 8–30 words, one per line of thought, no numbering.
For each prompt give its intents (one or two of informational, commercial, navigational, transactional) and a 4–8 word angle saying who asks it.
Do not invent statistics or brand claims inside the prompts.`,
    { schema: PROMPT_SCHEMA, maxTokens: 4000, temperature: 0.7 },
  );
  const ok = new Set<Intent4>(['informational', 'commercial', 'navigational', 'transactional']);
  const arr: unknown[] = Array.isArray((data as { prompts?: unknown[] })?.prompts) ? (data as { prompts: unknown[] }).prompts : [];
  const seen = new Set<string>();
  s.prompts = arr.flatMap((p, i): AiPrompt[] => {
    const o = p as { text?: unknown; intents?: unknown; angle?: unknown };
    const text = typeof o.text === 'string' ? o.text.replace(/\s+/g, ' ').trim().slice(0, 300) : '';
    if (text.length < 8 || seen.has(text.toLowerCase())) return [];
    seen.add(text.toLowerCase());
    const intents = (Array.isArray(o.intents) ? o.intents : []).filter((x): x is Intent4 => ok.has(x as Intent4)).slice(0, 2);
    return [{ id: `${info.provider}:${i}`, text, model: info.provider === 'gemini' ? 'gemini' : 'claude', modelId: info.model, intents: intents.length ? intents : [ruleIntent(text.toLowerCase())], angle: typeof o.angle === 'string' ? o.angle.slice(0, 80) : null }];
  });
  s.locationApplied = place;
  if (!s.prompts.length) s.status = 'empty';
  return s;
}

const LOADERS: Record<SectionKind, (q: ReportQuery) => Promise<Section>> = { google, serp, bing, youtube, amazon, ai };

export function isConnected(kind: SectionKind) {
  return kind === 'ai' ? hasAI() : hasDataForSEO();
}

function failed(kind: SectionKind, q: ReportQuery, e: unknown): Section {
  const s = base(kind, q, null, null);
  if (e instanceof DfsError) {
    s.status = e.kind === 'not_connected' ? 'not_connected' : 'unavailable';
    s.message = e.message;
  } else if (e instanceof LlmError) {
    s.status = e.kind === 'not_configured' ? 'not_connected' : 'unavailable';
    s.message = e.kind === 'rate_limited' ? 'The AI model is busy right now. Try again in a minute.' : 'The AI model could not answer right now.';
  } else {
    console.error('report section failed', kind, e);
    s.status = 'error';
    s.message = 'This source could not be loaded.';
  }
  return s;
}

/** Cached for 7 days per keyword, place and language. Failures are never cached, so a retry fetches again. */
export async function loadSection(kind: SectionKind, q: ReportQuery): Promise<Section> {
  if (!isConnected(kind)) return failed(kind, q, kind === 'ai' ? new LlmError('', 'not_configured') : new DfsError('No search-data provider is connected.', 'not_connected'));
  const cached = unstable_cache(async () => {
    const s = await LOADERS[kind](q);
    if (s.status !== 'ok' && s.status !== 'empty') throw new Error('not cacheable');
    return s;
  }, ['askindia-report-v1', kind, q.q, q.region, q.lang], { revalidate: CACHE_SECONDS, tags: ['report'] });
  const started = Date.now();
  try {
    const s = await cached();
    // A result fetched earlier keeps its own fetchedAt; mark it as cached when it was not fetched just now.
    return { ...s, cached: Date.parse(s.fetchedAt) < started - 5000 };
  } catch (e) {
    return failed(kind, q, e);
  }
}
