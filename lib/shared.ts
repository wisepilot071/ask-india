// Shared between browser and server: groups, options, types and formatting.

export type Intent = 'info' | 'buy' | 'local' | 'nav';
/**
 * One returned idea. `v` (monthly searches) and `cpc` (rupees) are `null` when no metric was returned for it:
 * a missing metric is never stored as zero. Rows saved before this rule may hold 0 for "unknown".
 */
export type Row = { q: string; v: number | null; cpc: number | null; intent: Intent; comp?: number; trend?: number[] };
export type GroupKey = 'questions' | 'prepositions' | 'comparisons' | 'alphabet' | 'numbers' | 'related';
export type ResultData = Record<GroupKey, Record<string, Row[]>>;
/** 'demo' remains only so rows saved by older versions still open with an "Example data" label. New searches never produce it. */
export type DataType = 'live' | 'ai' | 'demo';
/** What changed since the previous snapshot of the same search. */
export type Diff = { prevAt: string; added: string[]; gone: Record<string, string[]> };
export type SearchResponse = {
  data: ResultData;
  dataType: DataType;
  cached: boolean;
  fetchedAt: string;
  diff: Diff | null;
  remaining: number | null;
  plan: Plan;
  note?: string;
};
/** Branches (`g:m`) and single queries the user has hidden from a result. */
export type Hidden = { mods: string[]; queries: string[] };

// ---------- Accounts and fair-use limits ----------
// Ask India is free. 'anon' is a signed-out visitor; every signed-in account gets the same limits.
// Older rows may still carry 'starter' | 'growth' | 'business'; they are treated as an ordinary account.
export type Plan = 'anon' | 'free' | 'starter' | 'growth' | 'business';
export type Limits = {
  searchesDay: number; aiSourceMonth: number; insightsDay: number; articlesMonth: number;
  alerts: number; folders: number; projects: number; seats: number; compare: boolean; history: boolean;
};
/** Limits exist to protect shared capacity and paid upstream data, not to sell anything. Override with LIMIT_ANON / LIMIT_ACCOUNT. */
export const ANON_LIMITS: Limits = { searchesDay: 3, aiSourceMonth: 0, insightsDay: 0, articlesMonth: 3, alerts: 0, folders: 0, projects: 0, seats: 1, compare: false, history: false };
export const ACCOUNT_LIMITS: Limits = { searchesDay: 25, aiSourceMonth: 60, insightsDay: 10, articlesMonth: 10, alerts: 5, folders: 50, projects: 500, seats: 8, compare: true, history: true };
export const limitsForPlan = (p: Plan): Limits => (p === 'anon' ? ANON_LIMITS : ACCOUNT_LIMITS);
export type Insights = {
  summary: string;
  painPoints: string[];
  audiences: string[];
  contentIdeas: string[];
  businessIdeas: string[];
  seasonality: string;
  marketSize: string;
  cautions: string;
};

export const GROUPS: Record<GroupKey, { label: string; mods: string[] }> = {
  questions: { label: 'Questions', mods: ['what', 'why', 'how', 'which', 'where', 'when', 'who', 'can', 'is', 'are', 'will', 'kya', 'kaise', 'kaun sa', 'kitna'] },
  prepositions: { label: 'Prepositions', mods: ['for', 'with', 'without', 'near', 'to', 'under', 'in', 'from', 'after', 'during'] },
  comparisons: { label: 'Comparisons', mods: ['vs', 'versus', 'or', 'and', 'like', 'better than'] },
  alphabet: { label: 'A to Z', mods: 'abcdefghijklmnopqrstuvwxyz'.split('') },
  numbers: { label: 'Numbers', mods: '0123456789'.split('') },
  related: { label: 'Related', mods: ['related'] },
};
export const GROUP_KEYS = Object.keys(GROUPS) as GroupKey[];
/** Category colour used for the dot on each category pill and in the wheel. */
export const GROUP_COLOR: Record<GroupKey, string> = {
  questions: '#f28c28', prepositions: '#e0457b', comparisons: '#e8b21c', alphabet: '#3cc7c9', numbers: '#8b7cf6', related: '#2fb67c',
};

// Modifiers that usually come after the keyword in Indian search ("upsc kya hai", "laptop kitne ka").
export const SUFFIX_MODS = new Set(['kya', 'kaise', 'kitna']);

export const REGIONS = [
  'All India', 'Mumbai', 'Delhi', 'Bengaluru', 'Hyderabad', 'Chennai', 'Kolkata', 'Pune', 'Ahmedabad', 'Jaipur', 'Lucknow',
  'Maharashtra', 'Uttar Pradesh', 'Karnataka', 'Tamil Nadu', 'West Bengal', 'Gujarat', 'Telangana', 'Kerala', 'Rajasthan',
  'Bihar', 'Punjab', 'Madhya Pradesh', 'Andhra Pradesh', 'Odisha', 'Assam', 'Haryana',
] as const;

export const LANGS: { label: string; code: string }[] = [
  { label: 'English + Hinglish', code: 'en' },
  { label: 'English', code: 'en' },
  { label: 'Hindi', code: 'hi' },
  { label: 'Tamil', code: 'ta' },
  { label: 'Telugu', code: 'te' },
  { label: 'Bengali', code: 'bn' },
  { label: 'Marathi', code: 'mr' },
];

export const SOURCES = ['Google', 'YouTube', 'Google Shopping', 'AI assistants'] as const;
/** Sources answered by the AI model rather than by search-engine autocomplete. */
export const AI_SOURCE = 'AI assistants';

export const STUDIO_FORMATS = ['Blog article', 'YouTube script', 'Instagram carousel', 'LinkedIn post', 'Answer page (FAQ)', 'Product description', 'Email newsletter'];
export const STUDIO_TONES = ['Friendly and clear', 'Expert and detailed', 'Simple, for students', 'Persuasive'];
export const STUDIO_LANGUAGES = ['English', 'Hinglish', 'Hindi (Devanagari)'];

export const INTENT_LABEL: Record<Intent, string> = { info: 'Learn', buy: 'Buy', local: 'Local', nav: 'Brand' };

export function normKeyword(s: string) {
  // \p{M} keeps the vowel signs and viramas of Indic scripts (खिलौने, தமிழ்); without it they were stripped.
  return s.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s.&'-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
}

export function intentOf(q: string): Intent {
  if (/near me|open now|\bin (delhi|mumbai|bangalore|bengaluru|pune|chennai|hyderabad|kolkata|jaipur|lucknow|ahmedabad)\b/.test(q)) return 'local';
  if (/amazon|flipkart|zomato|swiggy|youtube|reddit|meesho|myntra|nykaa/.test(q)) return 'nav';
  if (/price|buy|under|emi|cheap|discount|offer|sale|wholesale|kitne|khareed|best|review|cost|deal|order/.test(q)) return 'buy';
  return 'info';
}

/** Numeric value for sorting and sizing only; a missing metric sorts as 0 but is never shown as 0. */
export const num = (v: number | null | undefined) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
export const hasNum = (v: number | null | undefined): v is number => typeof v === 'number' && Number.isFinite(v);

export function fmtV(v: number | null | undefined) {
  if (!hasNum(v)) return '–';
  if (v >= 1e7) return (v / 1e7).toFixed(1).replace(/\.0$/, '') + ' cr';
  if (v >= 1e5) return (v / 1e5).toFixed(1).replace(/\.0$/, '') + ' lakh';
  if (v >= 1e3) return (v / 1e3).toFixed(1).replace(/\.0$/, '') + 'k';
  return String(Math.round(v));
}
export const fmtR = (v: number | null | undefined) => (hasNum(v) ? '₹' + v.toFixed(2) : '–');

export function emptyData(): ResultData {
  const d = {} as ResultData;
  for (const g of GROUP_KEYS) { d[g] = {}; for (const m of GROUPS[g].mods) d[g][m] = []; }
  return d;
}

export function flatRows(d: ResultData | null) {
  const out: (Row & { g: GroupKey; m: string })[] = [];
  if (!d) return out;
  for (const g of GROUP_KEYS) for (const m of GROUPS[g].mods) for (const r of d[g]?.[m] || []) out.push({ ...r, g, m });
  return out;
}

export function searchUrl(source: string, q: string) {
  const e = encodeURIComponent(q);
  if (source === 'YouTube') return 'https://www.youtube.com/results?search_query=' + e;
  if (source === 'Google Shopping') return 'https://www.google.co.in/search?tbm=shop&q=' + e;
  return 'https://www.google.co.in/search?q=' + e;
}

export const modKey = (g: GroupKey, m: string) => `${g}:${m}`;

/** Removes hidden branches and queries. */
export function applyHidden(d: ResultData | null, h: Hidden | null): ResultData | null {
  if (!d || !h || (!h.mods.length && !h.queries.length)) return d;
  const mods = new Set(h.mods), qs = new Set(h.queries);
  const out = emptyData();
  for (const g of GROUP_KEYS) for (const m of GROUPS[g].mods) {
    out[g][m] = mods.has(modKey(g, m)) ? [] : (d[g]?.[m] || []).filter((r) => !qs.has(r.q));
  }
  return out;
}

/** Compares two results of the same search: queries that are new, and queries that dropped out (per `g:m`). */
export function diffData(prev: ResultData, cur: ResultData, prevAt: string): Diff {
  const before = new Set(flatRows(prev).map((r) => r.q));
  const now = new Set(flatRows(cur).map((r) => r.q));
  const added = [...now].filter((q) => !before.has(q));
  const gone: Record<string, string[]> = {};
  for (const g of GROUP_KEYS) for (const m of GROUPS[g].mods) {
    const lost = (prev[g]?.[m] || []).map((r) => r.q).filter((q) => !now.has(q));
    if (lost.length) gone[modKey(g, m)] = lost;
  }
  return { prevAt, added, gone };
}

/** Fills groups a stored result may lack (older saves have no Numbers group). */
export function normaliseData(d: unknown): ResultData {
  const out = emptyData();
  const src = (d && typeof d === 'object' ? d : {}) as Record<string, Record<string, Row[]>>;
  for (const g of GROUP_KEYS) for (const m of GROUPS[g].mods) {
    const arr = src[g]?.[m];
    out[g][m] = Array.isArray(arr) ? arr : [];
  }
  return out;
}

export function slugify(s: string) {
  return s.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 80);
}

export const dataTypeLabel = (t: DataType) => (t === 'live' ? 'Autocomplete suggestions (no search volumes)' : t === 'ai' ? 'AI-generated estimate' : 'Example data (not real searches)');
