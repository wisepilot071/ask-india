import { LANGS, REGIONS, normKeyword } from '../shared';
import type { ReportQuery } from './types';

/** Reads and cleans q, region and lang from URL search params. Returns null when the keyword is too short. */
export function parseReportQuery(p: URLSearchParams | Record<string, string | string[] | undefined>): ReportQuery | null {
  const get = (k: string) => {
    if (p instanceof URLSearchParams) return p.get(k) || '';
    const v = p[k];
    return (Array.isArray(v) ? v[0] : v) || '';
  };
  const q = normKeyword(get('q'));
  if (q.length < 2) return null;
  const region = (REGIONS as readonly string[]).includes(get('region')) ? get('region') : 'All India';
  const lang = LANGS.some((l) => l.label === get('lang')) ? get('lang') : LANGS[0].label;
  return { q, region, lang };
}

export function reportHref(q: ReportQuery) {
  const u = new URLSearchParams({ q: q.q });
  if (q.region !== 'All India') u.set('region', q.region);
  if (q.lang !== LANGS[0].label) u.set('lang', q.lang);
  return `/report?${u.toString()}`;
}
