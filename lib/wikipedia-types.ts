// Shared by the server and the browser.

/** Wikipedia editions Ask India offers. The edition is a language, not a country. */
export const WIKI_EDITIONS = [
  { code: 'en', project: 'en.wikipedia', name: 'English' },
  { code: 'hi', project: 'hi.wikipedia', name: 'Hindi' },
  { code: 'bn', project: 'bn.wikipedia', name: 'Bengali' },
  { code: 'ta', project: 'ta.wikipedia', name: 'Tamil' },
  { code: 'te', project: 'te.wikipedia', name: 'Telugu' },
  { code: 'mr', project: 'mr.wikipedia', name: 'Marathi' },
] as const;

export type WikiArticle = { title: string; description: string | null; url: string; pageId: number; project: string };

export type WikiSeries = {
  article: WikiArticle;
  access: 'all-access';
  agent: 'user';
  granularity: 'daily';
  /** UTC dates, inclusive. */
  start: string;
  end: string;
  /** One entry per UTC day; null means Wikimedia returned no value for that day (not zero). */
  points: { date: string; views: number | null }[];
  missingDays: number;
  total: number | null;
  source: string;
  retrievedAt: string;
};

/** Report language label -> a Wikipedia edition code. */
export function editionForLang(lang: string): string {
  const l = lang.toLowerCase();
  if (l.startsWith('hindi')) return 'hi';
  if (l.startsWith('bengali')) return 'bn';
  if (l.startsWith('tamil')) return 'ta';
  if (l.startsWith('telugu')) return 'te';
  if (l.startsWith('marathi')) return 'mr';
  return 'en';
}
