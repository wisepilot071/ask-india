import 'server-only';
// Loads one report section at a time. Each source fails on its own, never blocking the others, and every section
// records which service supplied it, when, and for which place.
import { unstable_cache } from 'next/cache';
import { GROUPS, LANGS } from '../shared';
import { AMAZON_DOWN, ENGINE_INFO, SuggestError, amazonOn, freeSuggestionsOn, pool, seedFor, suggest, type Engine } from '../suggest';
import { generateJson, hasAI, llmInfo, LlmError } from '../llm';
import { idea, keepRelevant, ruleIntent } from './map';
import type { AiPrompt, Intent4, ModGroup, ReportQuery, Section, SectionKind, SourceId } from './types';

// Suggestions change slowly; one day keeps the report fresh while sparing the free services.
const CACHE_SECONDS = 24 * 3600;

const langCode = (label: string) => (LANGS.find((l) => l.label === label) || LANGS[0]).code;

function base(kind: SectionKind, q: ReportQuery, provider: string | null, method: string | null): Section {
  return { kind, status: 'ok', ideas: [], prompts: [], provider, method, fetchedAt: new Date().toISOString(), locationRequested: q.region, locationApplied: null };
}

type Job = { g: ModGroup; m: string };

/** Every modifier, like the question wheel: questions, prepositions, comparisons, A to Z, related. */
const FULL_JOBS: Job[] = [
  { g: 'related', m: 'related' },
  ...(['questions', 'prepositions', 'comparisons', 'alphabet'] as const).flatMap((g) => GROUPS[g].mods.map((m) => ({ g, m }))),
];
/** A shorter set for the other sources, so one report does not hammer the free services. */
const SHORT_JOBS: Job[] = [
  { g: 'related', m: 'related' }, { g: 'questions', m: 'how' }, { g: 'questions', m: 'what' }, { g: 'questions', m: 'which' },
  { g: 'questions', m: 'kaise' }, { g: 'prepositions', m: 'for' }, { g: 'prepositions', m: 'under' }, { g: 'comparisons', m: 'vs' },
];

const SECTION_ENGINE: Record<Exclude<SectionKind, 'ai'>, { engine: Engine; source: SourceId; jobs: Job[] }> = {
  google: { engine: 'google', source: 'google', jobs: FULL_JOBS },
  youtube: { engine: 'youtube', source: 'youtube', jobs: SHORT_JOBS },
  shop: { engine: 'shopping', source: 'google_shopping', jobs: SHORT_JOBS },
  bing: { engine: 'bing', source: 'bing', jobs: SHORT_JOBS },
  ddg: { engine: 'duckduckgo', source: 'duckduckgo', jobs: SHORT_JOBS },
  amazon: { engine: 'amazon', source: 'amazon', jobs: SHORT_JOBS },
};

async function suggestions(kind: Exclude<SectionKind, 'ai'>, q: ReportQuery): Promise<Section> {
  const { engine, source, jobs } = SECTION_ENGINE[kind];
  const info = ENGINE_INFO[engine];
  const s = base(kind, q, info.provider, info.method);
  const hl = langCode(q.lang);
  // The first phrase runs alone, so a refusing service costs one request, not dozens.
  const first = await suggest(engine, seedFor(q.q, jobs[0].g, jobs[0].m), hl);
  const rest = await pool(jobs.slice(1), 5, (j) => suggest(engine, seedFor(q.q, j.g, j.m), hl).catch(() => [] as string[]));
  const lists = keepRelevant([first, ...rest], q.q, new Set<string>());
  jobs.forEach((j, i) => { for (const text of lists[i]) s.ideas.push(idea(text, source, j.g, j.m)); });
  // These services take a country, not a city or state.
  s.locationApplied = q.region === 'All India' ? 'India' : 'India (these services do not narrow to a city or state)';
  if (!s.ideas.length) s.status = 'empty';
  return s;
}

// ---------- AI Models: example prompts written by the AI model ----------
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
  if (!info) throw new LlmError('No AI model is connected.', 'not_configured');
  const s = base('ai', q, info.provider === 'gemini' ? 'Google Gemini' : 'Anthropic Claude', `${info.model} · generated examples`);
  const place = q.region === 'All India' ? 'India' : `${q.region}, India`;
  const { data } = await generateJson(
    `People in ${place} now ask AI assistants (ChatGPT, Gemini, Perplexity) full questions instead of typing short searches.
Write 24 realistic prompts that a person in ${place} might type into an AI assistant about: "${q.q}".
Mix: students researching a project, shoppers comparing options and prices in rupees, people looking for a specific brand or website, and people who want to buy now.
Use natural Indian English; include 3 in Hinglish. Each prompt 8–30 words, no numbering.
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

export function isConnected(kind: SectionKind) {
  return kind === 'ai' ? hasAI() : kind === 'amazon' ? amazonOn() : freeSuggestionsOn();
}

function failed(kind: SectionKind, q: ReportQuery, e: unknown): Section {
  const s = base(kind, q, null, null);
  if (e instanceof SuggestError) {
    s.status = e.kind === 'off' ? 'not_connected' : 'unavailable';
    s.message = e.message;
  } else if (e instanceof LlmError) {
    s.status = e.kind === 'not_configured' ? 'not_connected' : 'unavailable';
    s.message = e.kind === 'rate_limited' ? 'The AI model is busy right now. Try again in a minute.' : e.kind === 'not_configured' ? 'No AI model is connected.' : 'The AI model could not answer right now.';
  } else {
    console.error('report section failed', kind, e);
    s.status = 'error';
    s.message = 'This source could not be loaded.';
  }
  return s;
}

/** Cached for a day per keyword, place and language. Failures are never cached, so a retry fetches again. */
export async function loadSection(kind: SectionKind, q: ReportQuery, opts: { fresh?: boolean } = {}): Promise<Section> {
  if (kind === 'amazon' && freeSuggestionsOn() && !amazonOn()) return { ...base(kind, q, ENGINE_INFO.amazon.provider, ENGINE_INFO.amazon.method), status: 'unavailable', message: AMAZON_DOWN };
  if (!isConnected(kind)) return failed(kind, q, kind === 'ai' ? new LlmError('', 'not_configured') : new SuggestError('Free suggestion sources are switched off on this server.', 'off'));
  const cached = unstable_cache(async () => {
    const s = kind === 'ai' ? await ai(q) : await suggestions(kind, q);
    if (s.status !== 'ok' && s.status !== 'empty') throw new Error('not cacheable');
    return s;
  }, ['askindia-report-v2', kind, q.q, q.region, q.lang], { revalidate: CACHE_SECONDS, tags: ['report'] });
  const started = Date.now();
  try {
    // "Update" asks for live data now; the day-long copy is left for everyone else.
    if (opts.fresh) return { ...(kind === 'ai' ? await ai(q) : await suggestions(kind, q)), cached: false };
    const s = await cached();
    return { ...s, cached: Date.parse(s.fetchedAt) < started - 5000 };
  } catch (e) {
    return failed(kind, q, e);
  }
}
