// The unified AskIndia report: one keyword, many sources. Shared by server and browser.
// Every row and product carries the source it came from and when it was collected.

export type SourceId =
  | 'google' | 'google_paa' | 'bing'
  | 'youtube' | 'tiktok' | 'instagram'
  | 'google_shopping' | 'amazon'
  | 'gemini' | 'chatgpt' | 'claude';

export const SOURCE_FAMILY: Record<SourceId, Family> = {
  google: 'search', google_paa: 'search', bing: 'search',
  youtube: 'social', tiktok: 'social', instagram: 'social',
  google_shopping: 'shopping', amazon: 'shopping',
  gemini: 'ai', chatgpt: 'ai', claude: 'ai',
};

export type Family = 'ai' | 'search' | 'social' | 'shopping';

export const FAMILY_LABEL: Record<Family, string> = { ai: 'AI Models', search: 'Search Engines', social: 'Social Media', shopping: 'Shopping' };

export const SOURCE_LABEL: Record<SourceId, string> = {
  google: 'Google', google_paa: 'Google “People also ask”', bing: 'Bing',
  youtube: 'YouTube', tiktok: 'TikTok', instagram: 'Instagram',
  google_shopping: 'Google Shopping', amazon: 'Amazon',
  gemini: 'Gemini', chatgpt: 'ChatGPT', claude: 'Claude',
};

/** Which modifier family produced a search suggestion. */
export type ModGroup = 'questions' | 'prepositions' | 'comparisons' | 'alphabet' | 'numbers' | 'related' | 'paa';
export const MOD_LABEL: Record<ModGroup, string> = {
  questions: 'Questions', prepositions: 'Prepositions', comparisons: 'Comparisons', alphabet: 'A–Z', numbers: 'Numbers', related: 'Related', paa: 'People also ask',
};

export type Intent4 = 'informational' | 'commercial' | 'navigational' | 'transactional';
export const INTENT_SHORT: Record<Intent4, string> = { informational: 'I', commercial: 'C', navigational: 'N', transactional: 'T' };
export const INTENT_NAME: Record<Intent4, string> = { informational: 'Informational', commercial: 'Commercial', navigational: 'Navigational', transactional: 'Transactional' };

/** A keyword idea from a search, social or shopping source. Metrics are null when not returned (never 0 by default). */
export type KeywordIdea = {
  id: string;
  text: string;
  source: SourceId;
  group: ModGroup;
  modifier: string;
  /** Google Ads monthly searches, or Amazon monthly searches for Amazon rows. */
  volume: number | null;
  volumeSource: 'google_ads' | 'amazon' | null;
  cpcInr: number | null;
  cpcUsd: number | null;
  competition: number | null;
  intent: Intent4 | null;
  intentSource: 'dataforseo' | 'rules' | null;
  /** Optional extra detail, e.g. the answer snippet and link for a People-also-ask question. */
  detail?: { title?: string; url?: string; snippet?: string };
};

export type Product = {
  rank: number;
  title: string;
  /** Price in the listing's currency, as shown by the source. */
  price: number | null;
  priceText: string | null;
  currency: string | null;
  merchant: string | null;
  imageUrl: string | null;
  url: string | null;
  rating: number | null;
  reviews: number | null;
  source: 'google_shopping' | 'amazon';
};

export type AiPrompt = {
  id: string;
  text: string;
  /** Model that wrote this example prompt. These are generated examples, not observed user prompts. */
  model: SourceId;
  modelId: string;
  intents: Intent4[];
  /** Short reason the prompt fits the keyword, for students who want to see why it was suggested. */
  angle: string | null;
};

export type SectionStatus = 'ok' | 'empty' | 'not_connected' | 'unavailable' | 'error';

/**
 * Sections are loaded one by one so a slow or failing source never blocks the others.
 * google: autocomplete modifiers + Google Ads metrics; serp: one Google results page (People also ask, related searches,
 * product cards); bing: one Bing results page; youtube: YouTube autocomplete; amazon: Amazon keywords and products; ai: Gemini.
 */
export type SectionKind = 'google' | 'serp' | 'bing' | 'youtube' | 'amazon' | 'ai';
export const SECTION_KINDS: SectionKind[] = ['google', 'serp', 'ai', 'youtube', 'bing', 'amazon'];

export type Section = {
  kind: SectionKind;
  status: SectionStatus;
  /** Plain-language reason for any status other than ok. */
  message?: string;
  ideas: KeywordIdea[];
  products: Product[];
  prompts: AiPrompt[];
  /** Only on the google section: metrics for the searched keyword itself. */
  seed?: SeedMetrics | null;
  /** Who supplied the data and through which endpoint, for the provenance line and exports. */
  provider: string | null;
  method: string | null;
  fetchedAt: string;
  locationRequested: string;
  locationApplied: string | null;
  cached?: boolean;
};

export type SeedMetrics = {
  keyword: string;
  volume: number | null;
  cpcInr: number | null;
  cpcUsd: number | null;
  competition: number | null;
  competitionLevel: string | null;
  trend: { year: number; month: number; volume: number | null }[];
};

export type AiResponse = {
  prompt: string;
  model: SourceId;
  modelId: string;
  answer: string;
  /** true when the answer was written with Google Search grounding; false when the model answered from its own training. */
  grounded: boolean;
  sources: { title: string; url: string }[];
  sentiment: 'positive' | 'neutral' | 'negative' | 'mixed' | null;
  sentimentReason: string | null;
  /** Brands named in the answer. Each one was checked to appear in the answer text. */
  brands: { name: string; mentions: number }[];
  generatedAt: string;
};

export type ReportQuery = { q: string; region: string; lang: string };

