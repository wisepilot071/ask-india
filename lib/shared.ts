// Shared between browser and server: groups, options, types, formatting, demo data.

export type Intent = 'info' | 'buy' | 'local' | 'nav';
export type Row = { q: string; v: number; cpc: number; intent: Intent; comp?: number; trend?: number[] };
export type GroupKey = 'questions' | 'prepositions' | 'comparisons' | 'alphabet' | 'numbers' | 'related';
export type ResultData = Record<GroupKey, Record<string, Row[]>>;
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

// ---------- Plans ----------
export type Plan = 'anon' | 'free' | 'starter' | 'growth' | 'business';
export type PaidPlan = 'starter' | 'growth' | 'business';
export type Period = 'monthly' | 'annual' | 'lifetime';
export type Limits = {
  searchesDay: number; aiSourceMonth: number; insightsDay: number; articlesMonth: number;
  alerts: number; folders: number; projects: number; seats: number; compare: boolean; history: boolean;
};
export const PLAN_LABEL: Record<Plan, string> = { anon: 'Guest', free: 'Free', starter: 'Starter', growth: 'Growth', business: 'Business' };
export const LIMITS: Record<Plan, Limits> = {
  anon: { searchesDay: 3, aiSourceMonth: 0, insightsDay: 0, articlesMonth: 0, alerts: 0, folders: 0, projects: 0, seats: 1, compare: false, history: false },
  free: { searchesDay: 10, aiSourceMonth: 10, insightsDay: 3, articlesMonth: 2, alerts: 1, folders: 1, projects: 20, seats: 1, compare: false, history: true },
  starter: { searchesDay: 40, aiSourceMonth: 300, insightsDay: 20, articlesMonth: 10, alerts: 3, folders: 5, projects: 200, seats: 1, compare: true, history: true },
  growth: { searchesDay: 120, aiSourceMonth: 1500, insightsDay: 60, articlesMonth: 40, alerts: 10, folders: 50, projects: 2000, seats: 3, compare: true, history: true },
  business: { searchesDay: 400, aiSourceMonth: 6000, insightsDay: 200, articlesMonth: 150, alerts: 50, folders: 500, projects: 20000, seats: 10, compare: true, history: true },
};
/** Default prices in rupees. Override any of them with env PRICE_<PLAN>_<PERIOD>, e.g. PRICE_STARTER_MONTHLY. */
export const PRICES: Record<PaidPlan, Record<Period, number>> = {
  starter: { monthly: 199, annual: 1499, lifetime: 2999 },
  growth: { monthly: 499, annual: 3999, lifetime: 7999 },
  business: { monthly: 1499, annual: 11999, lifetime: 23999 },
};
export const PERIOD_DAYS: Record<Period, number | null> = { monthly: 30, annual: 365, lifetime: null };
export const PAID_PLANS: PaidPlan[] = ['starter', 'growth', 'business'];
export const isPaid = (p: Plan): p is PaidPlan => (PAID_PLANS as string[]).includes(p);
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

export const STUDIO_FORMATS = ['Blog article', 'YouTube script', 'Instagram carousel', 'LinkedIn post', 'Answer page (FAQ)'];
export const STUDIO_TONES = ['Friendly and clear', 'Expert and detailed', 'Simple, for students', 'Persuasive'];
export const STUDIO_LANGUAGES = ['English', 'Hinglish', 'Hindi (Devanagari)'];

export const INTENT_LABEL: Record<Intent, string> = { info: 'Learn', buy: 'Buy', local: 'Local', nav: 'Brand' };

export function normKeyword(s: string) {
  return s.toLowerCase().replace(/[^\p{L}\p{N}\s.&'-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
}

export function intentOf(q: string): Intent {
  if (/near me|open now|\bin (delhi|mumbai|bangalore|bengaluru|pune|chennai|hyderabad|kolkata|jaipur|lucknow|ahmedabad)\b/.test(q)) return 'local';
  if (/amazon|flipkart|zomato|swiggy|youtube|reddit|meesho|myntra|nykaa/.test(q)) return 'nav';
  if (/price|buy|under|emi|cheap|discount|offer|sale|wholesale|kitne|khareed|best|review|cost|deal|order/.test(q)) return 'buy';
  return 'info';
}

export function fmtV(v: number) {
  v = +v || 0;
  if (v >= 1e7) return (v / 1e7).toFixed(1).replace(/\.0$/, '') + ' cr';
  if (v >= 1e5) return (v / 1e5).toFixed(1).replace(/\.0$/, '') + ' lakh';
  if (v >= 1e3) return (v / 1e3).toFixed(1).replace(/\.0$/, '') + 'k';
  return String(Math.round(v));
}
export const fmtR = (v: number) => '₹' + (+v || 0).toFixed(2);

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

export const dataTypeLabel = (t: DataType) => (t === 'live' ? 'Live Google Ads data' : t === 'ai' ? 'AI estimate' : 'Example data');

// ---------- Demo data (used when no data keys are set, and for the first screen) ----------
function hash(s: string) { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967295; }
const T: Record<string, string[]> = {
  what: ['what is the best {k}', 'what is {k} price in india', 'what is {k} meaning in hindi', 'what to check before buying {k}'],
  why: ['why {k} is important', 'why {k} is so expensive in india', 'why {k} is trending', 'why choose {k}'],
  how: ['how to choose {k}', 'how to start {k} in india', 'how much {k} cost in india', 'how to get {k} for free'],
  which: ['which {k} is best in india', 'which {k} is best under budget', 'which {k} for beginners', 'which {k} brand is trusted'],
  where: ['where to buy {k} in india', 'where to learn {k} online', 'where to find {k} near me'],
  when: ['when to buy {k} for best price', 'when is {k} sale on amazon', 'when to start {k}'],
  who: ['who is the best {k} provider', 'who should use {k}', 'who sells {k} cheapest'],
  can: ['can students afford {k}', 'can i get {k} on emi', 'can {k} be done online'],
  is: ['is {k} worth it', 'is {k} safe', 'is {k} good for students'],
  are: ['are {k} worth buying in 2026', 'are {k} reviews genuine'],
  will: ['will {k} price drop', 'will {k} be useful in future'],
  kya: ['{k} kya hai', '{k} kya hota hai in hindi', 'kya {k} lena chahiye'],
  kaise: ['{k} kaise kare', '{k} kaise khareede', '{k} kaise shuru kare'],
  'kaun sa': ['kaun sa {k} best hai', 'kaun sa {k} le'],
  kitna: ['{k} kitne ka hai', '{k} me kitna kharcha'],
  for: ['{k} for students', '{k} for beginners', '{k} for women', '{k} for small business'],
  with: ['{k} with emi', '{k} with warranty', '{k} with free delivery'],
  without: ['{k} without credit card', '{k} without investment'],
  near: ['{k} near me', '{k} near me open now'],
  to: ['{k} to buy in 2026', '{k} to avoid'],
  under: ['{k} under 20000', '{k} under 50000', '{k} under 1 lakh'],
  in: ['{k} in india', '{k} in hindi', '{k} in bangalore', '{k} in delhi'],
  from: ['{k} from china', '{k} from amazon'],
  after: ['{k} after 12th', '{k} after graduation'],
  during: ['{k} during diwali sale', '{k} during exams'],
  vs: ['{k} vs alternatives', '{k} vs online option', '{k} vs second hand'],
  versus: ['{k} versus refurbished', '{k} versus renting'],
  or: ['{k} or rent', '{k} or diy'],
  and: ['{k} and accessories', '{k} and price list'],
  like: ['apps like {k}', '{k} like amazon'],
  'better than': ['better than {k}', '{k} better than imported'],
  related: ['best {k}', '{k} price', '{k} review', '{k} offers', 'top 10 {k}', '{k} reddit india', '{k} youtube', 'cheap {k}'],
};
const ALPHA: Record<string, string> = { a: 'app', b: 'brands', c: 'course', d: 'discount', e: 'emi', f: 'free', g: 'guide', h: 'hindi', i: 'india', j: 'jobs', k: 'kit', l: 'list', m: 'meaning', n: 'near me', o: 'online', p: 'price', q: 'quality', r: 'review', s: 'salary', t: 'tips', u: 'used', v: 'video', w: 'wholesale', x: 'xl size', y: 'youtube', z: 'zomato' };

const NUM: Record<string, string[]> = {
  '0': ['{k} 0 emi', '{k} 0 cost emi offer'], '1': ['{k} 1 year warranty', '{k} 10000 budget'], '2': ['{k} 2026', '{k} 20000 budget'],
  '3': ['{k} 3 year plan', '{k} 30000 budget'], '4': ['{k} 4 star rating', '{k} 40000 budget'], '5': ['{k} 5 best options', '{k} 50000 budget'],
  '6': ['{k} 6 months review'], '7': ['{k} 7 day return'], '8': ['{k} 8gb ram'], '9': ['{k} 99 offer'],
};

export function demoData(k: string, region = 'All India', source = 'Google'): ResultData {
  const out = emptyData();
  for (const g of GROUP_KEYS) for (const m of GROUPS[g].mods) {
    const tpl = g === 'alphabet' ? [`{k} ${ALPHA[m]}`] : g === 'numbers' ? NUM[m] : T[m] || [`${m} {k}`];
    out[g][m] = tpl.map((t) => {
      const q = t.replace('{k}', k);
      const h = hash(q + region + source);
      const v = Math.round(Math.pow(10, 1.6 + h * 3.2) / 10) * 10;
      const trend = Array.from({ length: 12 }, (_, i) => Math.round(v * (0.7 + 0.6 * hash(q + i))));
      return { q, v, cpc: +(2 + hash(q + 'c') * 38).toFixed(2), intent: intentOf(q), comp: Math.round(hash(q + 'k') * 100), trend };
    });
  }
  return out;
}
