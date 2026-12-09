// Pure helpers for report records. No network here, so they are unit-tested.
import type { Intent4, KeywordIdea, ModGroup, SourceId } from './types';

export const safeUrl = (v: unknown) => {
  if (typeof v !== 'string' || !v.trim()) return null;
  try { const u = new URL(v.trim()); return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : null; } catch { return null; }
};

/** Lower-cased, single-spaced text for de-duplication. */
export const clean = (s: string) => s.normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();

export const ideaId = (source: SourceId, text: string) => `${source}:${text}`;

export function idea(text: string, source: SourceId, group: ModGroup, modifier: string): KeywordIdea {
  return { id: ideaId(source, text), text, source, group, modifier, intent: ruleIntent(text) };
}

/** Google, YouTube, Shopping and Bing answer in the OpenSearch format: ["query", ["suggestion", ...], ...]. */
export function parseOpenSearch(j: unknown): string[] {
  const list = Array.isArray(j) && Array.isArray(j[1]) ? j[1] : [];
  return list.filter((x): x is string => typeof x === 'string' && !!x.trim()).map((x) => clean(x).slice(0, 200));
}

/** DuckDuckGo answers [{ "phrase": "..." }, ...]. */
/** Amazon's completion service: { suggestions: [{ value }] }. */
export function parseAmazon(j: unknown): string[] {
  const list = (j as { suggestions?: unknown })?.suggestions;
  if (!Array.isArray(list)) return [];
  return list.map((x) => (x && typeof x === 'object' ? (x as { value?: unknown }).value : null)).filter((v): v is string => typeof v === 'string').map(clean).filter(Boolean);
}

export function parseDuckDuckGo(j: unknown): string[] {
  const list = Array.isArray(j) ? j : [];
  return list.map((x) => (x && typeof x === 'object' ? (x as { phrase?: unknown }).phrase : null))
    .filter((x): x is string => typeof x === 'string' && !!x.trim()).map((x) => clean(x).slice(0, 200));
}

/** Intent from wording. A rough guide only; the report says so. */
export function ruleIntent(q: string): Intent4 {
  if (/\b(buy|price|prices|order|discount|offer|sale|cheap|emi|coupon|khareed|kitne ka|online|shop)\b/.test(q)) return 'transactional';
  if (/\b(best|top|vs|versus|review|reviews|compare|comparison|better|alternative|under \d)/.test(q)) return 'commercial';
  if (/\b(login|official|website|app|amazon|flipkart|myntra|meesho|nykaa|youtube|near me|contact|customer care)\b/.test(q)) return 'navigational';
  return 'informational';
}

/** Keeps suggestions that contain the topic's first word, drops the topic itself and repeats. */
export function keepRelevant(lists: string[][], topic: string, seen: Set<string>, max = 8): string[][] {
  const head = clean(topic).split(' ')[0];
  seen.add(clean(topic));
  return lists.map((l) => {
    const out: string[] = [];
    for (const s of l) {
      if (out.length >= max) break;
      if (!s.includes(head) || seen.has(s)) continue;
      seen.add(s);
      out.push(s);
    }
    return out;
  });
}
