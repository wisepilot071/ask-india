import 'server-only';
import { AI_SOURCE, LANGS, demoData, diffData, normaliseData, type DataType, type Diff, type ResultData } from './shared';
import { hasDataForSEO, liveData } from './dataforseo';
import { aiData, hasAnthropic } from './ai';
import { adminClient } from './supabase/server';
import { sha } from './server-utils';

export type Query = { keyword: string; region: string; lang: string; source: string };
export type Result = { data: ResultData; dataType: DataType; fetchedAt: string; diff: Diff | null; cached: boolean; note?: string };

export const cacheKey = (q: Query) => sha([q.keyword, q.region, q.lang, q.source].join('|'));
export const cacheDays = () => +(process.env.CACHE_DAYS || 30);

/** True when a paid data source can answer this query. */
export function canFetch(source: string) {
  return source === AI_SOURCE ? hasAnthropic() : hasDataForSEO() || hasAnthropic();
}

/** Fresh cached result, or null. */
export async function readCache(q: Query): Promise<Result | null> {
  const admin = adminClient();
  if (!admin) return null;
  const since = new Date(Date.now() - cacheDays() * 864e5).toISOString();
  const { data: hit } = await admin.from('search_cache').select('data, data_type, diff, created_at').eq('key', cacheKey(q)).gte('created_at', since).maybeSingle();
  if (!hit) return null;
  return { data: normaliseData(hit.data), dataType: hit.data_type as DataType, fetchedAt: hit.created_at, diff: (hit.diff as Diff) || null, cached: true };
}

/** Latest cached result regardless of age (for public research pages). */
export async function readAnyCache(q: Query): Promise<Result | null> {
  const admin = adminClient();
  if (!admin) return null;
  const { data: hit } = await admin.from('search_cache').select('data, data_type, diff, created_at').eq('key', cacheKey(q)).maybeSingle();
  if (!hit) return null;
  return { data: normaliseData(hit.data), dataType: hit.data_type as DataType, fetchedAt: hit.created_at, diff: (hit.diff as Diff) || null, cached: true };
}

/** Calls the data sources (live first, AI as fallback). Throws when nothing can answer. */
async function fetchData(q: Query): Promise<{ data: ResultData; dataType: DataType; note?: string }> {
  const lang = LANGS.find((l) => l.label === q.lang) || LANGS[0];
  if (q.source === AI_SOURCE) {
    if (!hasAnthropic()) throw new Error('AI questions need an Anthropic API key.');
    return { data: await aiData(q.keyword, q.region, q.lang, q.source), dataType: 'ai', note: 'Modelled questions people ask AI assistants (AI estimate).' };
  }
  if (hasDataForSEO()) {
    try { return { data: await liveData(q.keyword, q.region, lang.code, q.source), dataType: 'live' }; }
    catch (e) {
      if (!hasAnthropic()) throw e;
      return { data: await aiData(q.keyword, q.region, q.lang, q.source), dataType: 'ai', note: 'Live data was unavailable, so these are AI estimates.' };
    }
  }
  if (hasAnthropic()) return { data: await aiData(q.keyword, q.region, q.lang, q.source), dataType: 'ai', note: 'AI estimates: add DataForSEO keys for Google Ads volumes.' };
  return { data: demoData(q.keyword, q.region, q.source), dataType: 'demo', note: 'Example data: add DataForSEO keys for real search volumes.' };
}

/** Fetches fresh data, compares it with the previous snapshot and stores both. */
export async function fetchFresh(q: Query): Promise<Result> {
  const { data, dataType, note } = await fetchData(q);
  const fetchedAt = new Date().toISOString();
  const admin = adminClient();
  let diff: Diff | null = null;
  if (admin && dataType !== 'demo') {
    const key = cacheKey(q);
    const { data: prev } = await admin.from('search_snapshots').select('data, created_at').eq('key', key).order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (prev) diff = diffData(normaliseData(prev.data), data, prev.created_at);
    await admin.from('search_snapshots').insert({ key, data, data_type: dataType, created_at: fetchedAt });
    await admin.from('search_cache').upsert({ key, keyword: q.keyword, region: q.region, lang: q.lang, source: q.source, data, data_type: dataType, diff, created_at: fetchedAt });
  }
  return { data, dataType, fetchedAt, diff, cached: false, note };
}
