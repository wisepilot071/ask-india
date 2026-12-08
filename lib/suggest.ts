import 'server-only';
// Free autocomplete suggestions from Google, YouTube, Google Shopping, Bing and DuckDuckGo.
// These are the public suggestion services the search boxes themselves use. They need no key and cost nothing,
// but they are unofficial: they can rate-limit or change without notice, and they return no search volumes.
// Only the search phrase (topic + modifier) is sent; never anything about the user.
import { GROUPS, GROUP_KEYS, SUFFIX_MODS, emptyData, intentOf, type ResultData } from './shared';
import { clean, parseAmazon, parseDuckDuckGo, parseOpenSearch } from './report/map';

export type Engine = 'google' | 'youtube' | 'shopping' | 'bing' | 'duckduckgo' | 'amazon';

/** On unless FREE_SUGGESTIONS=0 (the test server turns it off to test the "nothing connected" path). */
export const freeSuggestionsOn = () => process.env.FREE_SUGGESTIONS !== '0';

/**
 * Amazon India is off until a fresh check succeeds: on 8 Dec 2026 its completion service answered HTTP 502 to every request.
 * Set AMAZON_SUGGESTIONS=1 after a successful smoke test to call it live.
 */
export const amazonOn = () => freeSuggestionsOn() && process.env.AMAZON_SUGGESTIONS === '1';
export const AMAZON_DOWN = 'Amazon India suggestions are temporarily unavailable: the last check (8 Dec 2026) got an upstream error (HTTP 502), so Ask India is not calling it. Google Shopping suggestions are ready.';

export const ENGINE_INFO: Record<Engine, { provider: string; method: string }> = {
  google: { provider: 'Google suggestions', method: 'suggestqueries.google.com (free, unofficial), country India' },
  youtube: { provider: 'YouTube suggestions', method: 'suggestqueries.google.com ds=yt (free, unofficial), country India' },
  shopping: { provider: 'Google Shopping suggestions', method: 'suggestqueries.google.com ds=sh (free, unofficial), country India' },
  bing: { provider: 'Bing suggestions', method: 'api.bing.com/osjson.aspx (free, unofficial), market en-IN' },
  duckduckgo: { provider: 'DuckDuckGo suggestions', method: 'duckduckgo.com/ac (free, unofficial), region India' },
  amazon: { provider: 'Amazon India suggestions', method: 'completion.amazon.in (free, unofficial), marketplace India' },
};

export class SuggestError extends Error {
  constructor(message: string, public kind: 'off' | 'blocked' | 'failed') { super(message); }
}

function urlFor(engine: Engine, q: string, hl: string) {
  const e = encodeURIComponent(q);
  switch (engine) {
    case 'google': return `https://suggestqueries.google.com/complete/search?client=firefox&hl=${hl}&gl=in&q=${e}`;
    case 'youtube': return `https://suggestqueries.google.com/complete/search?client=firefox&ds=yt&hl=${hl}&gl=in&q=${e}`;
    case 'shopping': return `https://suggestqueries.google.com/complete/search?client=firefox&ds=sh&hl=${hl}&gl=in&q=${e}`;
    case 'bing': return `https://api.bing.com/osjson.aspx?query=${e}&market=${hl === 'en' ? 'en-IN' : hl + '-IN'}`;
    case 'duckduckgo': return `https://duckduckgo.com/ac/?q=${e}&kl=in-en`;
    case 'amazon': return `https://completion.amazon.in/api/2017/suggestions?limit=11&prefix=${e}&suggestion-type=KEYWORD&mid=A21TJRUUN4KGV&alias=aps`;
  }
}

/** Suggestions for one phrase, lower-cased. Throws SuggestError when the service refuses. */
export async function suggest(engine: Engine, q: string, hl = 'en'): Promise<string[]> {
  if (!freeSuggestionsOn()) throw new SuggestError('Free suggestion sources are switched off on this server.', 'off');
  let res: Response | null = null;
  // One retry, only for upstream errors that are usually brief (502/503/504). Timeouts and refusals are not retried.
  for (let attempt = 0; attempt < 2; attempt++) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 8000);
    try {
      res = await fetch(urlFor(engine, q, hl), { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; AskIndia/1.0)', Accept: 'application/json' }, signal: ctrl.signal, cache: 'no-store' });
    } catch {
      throw new SuggestError('The suggestion service did not answer in time.', 'failed');
    } finally { clearTimeout(t); }
    if (![502, 503, 504].includes(res.status) || attempt === 1) break;
    await new Promise((r) => setTimeout(r, 300 + Math.random() * 300));
  }
  if (!res) throw new SuggestError('The suggestion service did not answer.', 'failed');
  if (res.status >= 500) throw new SuggestError(`The suggestion service had an upstream error (HTTP ${res.status}).`, 'failed');
  if (res.status === 429 || res.status === 403) throw new SuggestError('The suggestion service is limiting requests right now.', 'blocked');
  if (!res.ok) throw new SuggestError('The suggestion service returned an error.', 'failed');
  // Google answers in the page's charset; reading bytes and decoding as UTF-8 keeps Hindi and other scripts intact.
  const body = new TextDecoder('utf-8').decode(await res.arrayBuffer());
  let j: unknown;
  try { j = JSON.parse(body); } catch { throw new SuggestError('The suggestion service returned something unexpected.', 'failed'); }
  return engine === 'duckduckgo' ? parseDuckDuckGo(j) : engine === 'amazon' ? parseAmazon(j) : parseOpenSearch(j);
}

export async function pool<T, R>(items: T[], size: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (i < items.length) { const n = i++; out[n] = await fn(items[n]); }
  }));
  return out;
}

/** Phrase sent for a modifier, following the order Indians type them (“upsc kya hai”, “what is upsc”). */
export function seedFor(q: string, g: string, m: string) {
  if (g === 'related') return q;
  if (g === 'questions' && !SUFFIX_MODS.has(m)) return `${m} ${q}`;
  return `${q} ${m}`;
}

/** The older explorer's data shape (wheel, cards, table), filled from free suggestions. No volumes. */
export async function suggestData(keyword: string, hl: string, source: string): Promise<ResultData> {
  const engine: Engine = source === 'YouTube' ? 'youtube' : source === 'Google Shopping' ? 'shopping' : 'google';
  const jobs: { g: (typeof GROUP_KEYS)[number]; m: string }[] = [];
  for (const g of GROUP_KEYS) for (const m of GROUPS[g].mods) jobs.push({ g, m });
  const first = await suggest(engine, seedFor(keyword, jobs[0].g, jobs[0].m), hl);
  const rest = await pool(jobs.slice(1), 6, (j) => suggest(engine, seedFor(keyword, j.g, j.m), hl).catch(() => [] as string[]));
  const lists = [first, ...rest];
  const data = emptyData();
  const seen = new Set<string>([clean(keyword)]);
  const head = keyword.split(' ')[0];
  jobs.forEach((j, idx) => {
    const list = lists[idx].filter((s) => s.includes(head) && !seen.has(s)).slice(0, 8);
    list.forEach((s) => seen.add(s));
    data[j.g][j.m] = list.map((q) => ({ q, v: null, cpc: null, intent: intentOf(q) }));
  });
  return data;
}
