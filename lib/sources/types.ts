// Published-source records shared by the server and the browser.

/**
 * What Ask India knows about access to the full text. It does not claim more than the provider reported:
 * - open_copy_listed: the provider lists an open-access copy (not fetched or checked by Ask India yet)
 * - abstract_only: no open copy is listed, but the provider returned an abstract
 * - metadata_only: only bibliographic details are available
 */
export type AccessLevel = 'open_copy_listed' | 'abstract_only' | 'metadata_only';

export type SourceProvider = 'openalex' | 'crossref';

/** Correction, retraction or other notice attached to a work. */
export type SourceUpdate = { type: string; doi: string | null; date: string | null; source: string | null };

export type SourceRecord = {
  /** Stable Ask India id: `doi:<doi>` when a DOI exists, else `<provider>:<id>`. */
  id: string;
  provider: SourceProvider;
  providerId: string;
  doi: string | null;
  title: string;
  authors: string[];
  authorCount: number;
  year: number | null;
  published: string | null;
  venue: string | null;
  publisher: string | null;
  type: string | null;
  language: string | null;
  abstract: string | null;
  access: AccessLevel;
  oaStatus: string | null;
  openUrl: string | null;
  landingUrl: string | null;
  license: string | null;
  citedBy: number | null;
  /** true / false as reported by the provider; null when the provider gave no retraction status. */
  retracted: boolean | null;
  updates: SourceUpdate[];
  /** Warnings about the venue reported by the provider, e.g. a suspected hijacked journal. */
  flags: string[];
  /** Which provider supplied which part of the record, e.g. { metadata: 'crossref', access: 'openalex' }. */
  origins: Record<string, SourceProvider>;
  fetchedAt: string;
};

export type SourceSearchParams = {
  q: string;
  fromYear: number | null;
  toYear: number | null;
  openOnly: boolean;
  type: string | null;
  page: number;
};

export type SourceSearchResponse = {
  results: SourceRecord[];
  total: number | null;
  page: number;
  perPage: number;
  provider: 'openalex';
  query: SourceSearchParams;
  fetchedAt: string;
};

export const SOURCE_TYPES = ['article', 'review', 'book', 'book-chapter', 'dissertation', 'report', 'dataset', 'preprint'] as const;

export const ACCESS_LABEL: Record<AccessLevel, string> = {
  open_copy_listed: 'Open copy listed',
  abstract_only: 'Abstract only',
  metadata_only: 'Details only, no abstract',
};

export const PROVIDER_LABEL: Record<SourceProvider, string> = { openalex: 'OpenAlex', crossref: 'Crossref' };
