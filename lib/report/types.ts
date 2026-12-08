// The unified Ask India report: one keyword, many sources. Shared by server and browser.
// Every row carries the source it came from; every section says when and how it was collected.

export type SourceId =
  | 'google' | 'bing' | 'duckduckgo'
  | 'youtube' | 'tiktok' | 'instagram'
  | 'google_shopping' | 'amazon'
  | 'gemini' | 'chatgpt' | 'claude';

export type Family = 'ai' | 'search' | 'social' | 'shopping';

export const SOURCE_FAMILY: Record<SourceId, Family> = {
  google: 'search', bing: 'search', duckduckgo: 'search',
  youtube: 'social', tiktok: 'social', instagram: 'social',
  google_shopping: 'shopping', amazon: 'shopping',
  gemini: 'ai', chatgpt: 'ai', claude: 'ai',
};

export const FAMILY_LABEL: Record<Family, string> = { ai: 'AI Models', search: 'Search Engines', social: 'Social Media', shopping: 'Shopping' };

export const SOURCE_LABEL: Record<SourceId, string> = {
  google: 'Google', bing: 'Bing', duckduckgo: 'DuckDuckGo',
  youtube: 'YouTube', tiktok: 'TikTok', instagram: 'Instagram',
  google_shopping: 'Google Shopping', amazon: 'Amazon',
  gemini: 'Gemini', chatgpt: 'ChatGPT', claude: 'Claude',
};

/** Which modifier family produced a suggestion. */
export type ModGroup = 'questions' | 'prepositions' | 'comparisons' | 'alphabet' | 'related';
export const MOD_LABEL: Record<ModGroup, string> = {
  questions: 'Questions', prepositions: 'Prepositions', comparisons: 'Comparisons', alphabet: 'A–Z', related: 'Related',
};

export type Intent4 = 'informational' | 'commercial' | 'navigational' | 'transactional';
export const INTENT_SHORT: Record<Intent4, string> = { informational: 'I', commercial: 'C', navigational: 'N', transactional: 'T' };
export const INTENT_NAME: Record<Intent4, string> = { informational: 'Informational', commercial: 'Commercial', navigational: 'Navigational', transactional: 'Transactional' };

/** A suggestion people see when they type the topic into a search box. Intent is guessed from wording. */
export type KeywordIdea = {
  id: string;
  text: string;
  source: SourceId;
  group: ModGroup;
  modifier: string;
  intent: Intent4;
};

export type AiPrompt = {
  id: string;
  text: string;
  /** Model that wrote this example prompt. These are generated examples, not observed user prompts. */
  model: SourceId;
  modelId: string;
  intents: Intent4[];
  /** Short note on who might ask it. */
  angle: string | null;
};

export type SectionStatus = 'ok' | 'empty' | 'not_connected' | 'unavailable' | 'error';

/**
 * Sections load one by one so a slow or failing source never blocks the others.
 * google, youtube, shop, bing, ddg: free autocomplete suggestions; ai: example prompts from the AI model.
 */
export type SectionKind = 'google' | 'youtube' | 'shop' | 'bing' | 'ddg' | 'amazon' | 'ai';
export const SECTION_KINDS: SectionKind[] = ['google', 'ai', 'youtube', 'shop', 'bing', 'ddg', 'amazon'];

export type Section = {
  kind: SectionKind;
  status: SectionStatus;
  /** Plain-language reason for any status other than ok. */
  message?: string;
  ideas: KeywordIdea[];
  prompts: AiPrompt[];
  /** Who supplied the data and through which service, for the provenance line and exports. */
  provider: string | null;
  method: string | null;
  fetchedAt: string;
  locationRequested: string;
  locationApplied: string | null;
  cached?: boolean;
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
