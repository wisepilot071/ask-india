import 'server-only';
// Published-source providers. OpenAlex (search, access, retraction flag) and Crossref (DOI metadata, update notices).
// Both are open scholarly APIs and need no key. Only the public query text or DOI is sent to them.
import { abstractFromInvertedIndex, doiUrl, normalizeDoi, safeHttpUrl, stripMarkup } from './format';
import type { AccessLevel, SourceRecord, SourceSearchParams, SourceSearchResponse, SourceUpdate } from './types';

export class SourceProviderError extends Error {
  constructor(message: string, public kind: 'rate_limited' | 'not_found' | 'unavailable' | 'bad_request', public provider: 'openalex' | 'crossref') { super(message); }
}

const OPENALEX = 'https://api.openalex.org';
const CROSSREF = 'https://api.crossref.org';
const PER_PAGE = 15;
const UA = `AskIndia/1.0 (+${(process.env.NEXT_PUBLIC_SITE_URL || 'https://ask-india.vercel.app').replace(/\/$/, '')})`;

const OA_SELECT = [
  'id', 'doi', 'display_name', 'publication_year', 'publication_date', 'type', 'language', 'open_access', 'is_retracted',
  'primary_location', 'best_oa_location', 'authorships', 'abstract_inverted_index', 'cited_by_count',
].join(',');

async function getJson(url: string, provider: 'openalex' | 'crossref', revalidate: number) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 12000);
  let res: Response;
  try {
    res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: ctrl.signal, next: { revalidate } });
  } catch {
    throw new SourceProviderError(`${provider === 'openalex' ? 'OpenAlex' : 'Crossref'} did not respond in time.`, 'unavailable', provider);
  } finally { clearTimeout(t); }
  if (res.status === 404) throw new SourceProviderError('No record was found.', 'not_found', provider);
  if (res.status === 429) {
    throw new SourceProviderError(provider === 'openalex'
      ? 'OpenAlex’s shared free allowance is used up for now. Try again later, or ask the site owner to add an OpenAlex API key.'
      : 'Crossref is limiting requests right now. Try again in a minute.', 'rate_limited', provider);
  }
  if (res.status >= 400 && res.status < 500) throw new SourceProviderError('The source index did not accept this search.', 'bad_request', provider);
  if (!res.ok) throw new SourceProviderError(`${provider === 'openalex' ? 'OpenAlex' : 'Crossref'} returned an error (${res.status}).`, 'unavailable', provider);
  return res.json();
}

const withKey = (u: URL) => {
  if (process.env.OPENALEX_API_KEY) u.searchParams.set('api_key', process.env.OPENALEX_API_KEY);
  return u;
};
const withMailto = (u: URL) => {
  if (process.env.CROSSREF_MAILTO) u.searchParams.set('mailto', process.env.CROSSREF_MAILTO);
  return u;
};

const str = (v: unknown, max = 600) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
const int = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.trunc(v) : null);

type OaWork = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

export function mapOpenAlexWork(w: OaWork, fetchedAt: string): SourceRecord {
  const doi = normalizeDoi(w.doi);
  const providerId = String(w.id || '').replace('https://openalex.org/', '') || 'unknown';
  const abstract = abstractFromInvertedIndex(w.abstract_inverted_index);
  const oa = w.open_access || {};
  const openUrl = safeHttpUrl(oa.oa_url) || safeHttpUrl(w.best_oa_location?.pdf_url) || safeHttpUrl(w.best_oa_location?.landing_page_url);
  const access: AccessLevel = oa.is_oa && openUrl ? 'open_copy_listed' : abstract ? 'abstract_only' : 'metadata_only';
  const auth: OaWork[] = Array.isArray(w.authorships) ? w.authorships : [];
  const src = w.primary_location?.source || null;
  const flags: string[] = [];
  if (src?.is_suspected_hijacked) flags.push('OpenAlex flags this journal as possibly hijacked');
  return {
    id: doi ? `doi:${doi}` : `openalex:${providerId}`,
    provider: 'openalex',
    providerId,
    doi,
    title: str(w.display_name, 500) || '(untitled record)',
    authors: auth.slice(0, 12).map((a) => str(a?.author?.display_name, 120)).filter((x): x is string => !!x),
    authorCount: auth.length,
    year: int(w.publication_year),
    published: str(w.publication_date, 20),
    venue: str(src?.display_name, 300),
    publisher: str(src?.host_organization_name, 300),
    type: str(w.type, 40),
    language: str(w.language, 10),
    abstract,
    access,
    oaStatus: str(oa.oa_status, 20),
    openUrl,
    landingUrl: safeHttpUrl(w.primary_location?.landing_page_url) || (doi ? doiUrl(doi) : null),
    license: str(w.best_oa_location?.license || w.primary_location?.license, 60),
    citedBy: int(w.cited_by_count),
    retracted: typeof w.is_retracted === 'boolean' ? w.is_retracted : null,
    updates: [],
    flags,
    origins: { metadata: 'openalex', access: 'openalex', retraction: 'openalex' },
    fetchedAt,
  };
}

export async function searchOpenAlex(p: SourceSearchParams): Promise<SourceSearchResponse> {
  const u = new URL(OPENALEX + '/works');
  u.searchParams.set('search', p.q);
  u.searchParams.set('per_page', String(PER_PAGE));
  u.searchParams.set('page', String(p.page));
  u.searchParams.set('select', OA_SELECT);
  const filters: string[] = [];
  if (p.fromYear) filters.push(`from_publication_date:${p.fromYear}-01-01`);
  if (p.toYear) filters.push(`to_publication_date:${p.toYear}-12-31`);
  if (p.openOnly) filters.push('open_access.is_oa:true');
  if (p.type) filters.push(`type:${p.type}`);
  if (filters.length) u.searchParams.set('filter', filters.join(','));
  const j = await getJson(withKey(u).toString(), 'openalex', 3600);
  const fetchedAt = new Date().toISOString();
  const results: SourceRecord[] = (Array.isArray(j?.results) ? j.results : []).map((w: OaWork) => mapOpenAlexWork(w, fetchedAt));
  return { results, total: int(j?.meta?.count), page: p.page, perPage: PER_PAGE, provider: 'openalex', query: p, fetchedAt };
}

/** One OpenAlex work by its id (e.g. W2741809807). Used when a source without a DOI is saved, so the stored record comes from OpenAlex, not the browser. */
export async function fetchOpenAlexWork(id: string): Promise<SourceRecord> {
  if (!/^W\d{1,12}$/.test(id)) throw new SourceProviderError('That is not an OpenAlex work id.', 'bad_request', 'openalex');
  const u = new URL(`${OPENALEX}/works/${id}`);
  u.searchParams.set('select', OA_SELECT);
  const j = await getJson(withKey(u).toString(), 'openalex', 3600);
  if (!j?.id) throw new SourceProviderError('OpenAlex has no work with that id.', 'not_found', 'openalex');
  return mapOpenAlexWork(j as OaWork, new Date().toISOString());
}

export function mapCrossrefWork(m: OaWork, fetchedAt: string): SourceRecord {
  const doi = normalizeDoi(m.DOI);
  if (!doi) throw new SourceProviderError('Crossref returned a record without a DOI.', 'unavailable', 'crossref');
  const parts: number[] | undefined = m.issued?.['date-parts']?.[0];
  const year = parts && Number.isInteger(parts[0]) ? parts[0] : null;
  const published = parts && parts.length ? parts.map((n, i) => (i ? String(n).padStart(2, '0') : String(n))).join('-') : null;
  const authors: OaWork[] = Array.isArray(m.author) ? m.author : [];
  const updates: SourceUpdate[] = (Array.isArray(m['updated-by']) ? m['updated-by'] : []).map((x: OaWork) => ({
    type: str(x.type, 40) || 'update',
    doi: normalizeDoi(x.DOI),
    date: str(x.updated?.['date-time'], 30)?.slice(0, 10) ?? null,
    source: str(x.source, 40),
  }));
  const abstract = stripMarkup(m.abstract);
  return {
    id: `doi:${doi}`,
    provider: 'crossref',
    providerId: doi,
    doi,
    title: str(Array.isArray(m.title) ? m.title[0] : m.title, 500) || '(untitled record)',
    authors: authors.slice(0, 12).map((a) => str([a.given, a.family].filter(Boolean).join(' ') || a.name, 120)).filter((x): x is string => !!x),
    authorCount: authors.length,
    year,
    published,
    venue: str(Array.isArray(m['container-title']) ? m['container-title'][0] : null, 300),
    publisher: str(m.publisher, 300),
    type: str(m.type, 40),
    language: str(m.language, 10),
    abstract,
    access: abstract ? 'abstract_only' : 'metadata_only',
    oaStatus: null,
    openUrl: null,
    landingUrl: doiUrl(doi),
    license: str(Array.isArray(m.license) ? m.license[0]?.URL : null, 200),
    citedBy: int(m['is-referenced-by-count']),
    // Crossref lists retraction notices it knows about (including Retraction Watch data). No notice is not proof of a clean record.
    retracted: updates.some((x) => x.type === 'retraction' || x.type === 'withdrawal') ? true : null,
    updates,
    flags: [],
    origins: { metadata: 'crossref', retraction: 'crossref' },
    fetchedAt,
  };
}

/**
 * Looks up one DOI. Crossref supplies the bibliographic record and update notices; OpenAlex adds open-access
 * status and its retraction flag. Either provider failing still returns what the other found.
 */
export async function lookupDoi(raw: string): Promise<{ record: SourceRecord; notes: string[] }> {
  const doi = normalizeDoi(raw);
  if (!doi) throw new SourceProviderError('That is not a DOI. A DOI starts with 10. followed by a slash, like 10.1038/nature12373.', 'bad_request', 'crossref');
  const fetchedAt = new Date().toISOString();
  const cr = withMailto(new URL(`${CROSSREF}/works/${encodeURIComponent(doi)}`));
  const oa = withKey(new URL(`${OPENALEX}/works/doi:${doi}`));
  oa.searchParams.set('select', OA_SELECT);
  const [c, o] = await Promise.allSettled([getJson(cr.toString(), 'crossref', 86400), getJson(oa.toString(), 'openalex', 86400)]);
  const notes: string[] = [];
  const crRec = c.status === 'fulfilled' && c.value?.message ? mapCrossrefWork(c.value.message, fetchedAt) : null;
  const oaRec = o.status === 'fulfilled' && o.value?.id ? mapOpenAlexWork(o.value, fetchedAt) : null;
  if (c.status === 'rejected') notes.push(c.reason instanceof SourceProviderError && c.reason.kind === 'not_found' ? 'Crossref has no record of this DOI.' : 'Crossref could not be reached, so publisher details and update notices are missing.');
  if (o.status === 'rejected') notes.push(o.reason instanceof SourceProviderError && o.reason.kind === 'not_found' ? 'OpenAlex has no record of this DOI, so open-access status is unknown.' : 'OpenAlex could not be reached, so open-access status is unknown.');
  if (!crRec && !oaRec) {
    const allMissing = [c, o].every((x) => x.status === 'rejected' && x.reason instanceof SourceProviderError && x.reason.kind === 'not_found');
    throw new SourceProviderError(allMissing ? 'No record was found for this DOI in Crossref or OpenAlex.' : 'The DOI services are not responding. Try again in a minute.', allMissing ? 'not_found' : 'unavailable', 'crossref');
  }
  if (crRec && oaRec) {
    // Crossref is the registration agency, so its metadata wins; OpenAlex supplies access and adds its own retraction flag.
    const record: SourceRecord = {
      ...crRec,
      abstract: crRec.abstract || oaRec.abstract,
      access: oaRec.access === 'open_copy_listed' ? 'open_copy_listed' : (crRec.abstract || oaRec.abstract) ? 'abstract_only' : 'metadata_only',
      oaStatus: oaRec.oaStatus,
      openUrl: oaRec.openUrl,
      citedBy: crRec.citedBy,
      retracted: crRec.retracted === true || oaRec.retracted === true ? true : oaRec.retracted,
      flags: oaRec.flags,
      origins: { metadata: 'crossref', abstract: crRec.abstract ? 'crossref' : 'openalex', access: 'openalex', retraction: crRec.retracted ? 'crossref' : 'openalex' },
    };
    if (crRec.title.toLowerCase() !== oaRec.title.toLowerCase()) notes.push('Crossref and OpenAlex give slightly different titles; the Crossref title is shown.');
    return { record, notes };
  }
  return { record: (crRec || oaRec)!, notes };
}
