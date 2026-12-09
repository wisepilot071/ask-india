import 'server-only';
import { unstable_cache } from 'next/cache';
import type { ReportQuery } from './types';

export type TrendPoint = { t: string; label: string; v: number; partial?: boolean };
export type TrendsResult = {
  status: 'ok' | 'empty' | 'error' | 'not_connected';
  message?: string; points: TrendPoint[]; geo: string; geoLabel: string; fetchedAt: string;
};

/** Google Trends works by country and state, not city: a city uses its state. */
const GEO: Record<string, [string, string]> = {
  Mumbai: ['IN-MH', 'Maharashtra'], Pune: ['IN-MH', 'Maharashtra'], Maharashtra: ['IN-MH', 'Maharashtra'],
  Delhi: ['IN-DL', 'Delhi'], Bengaluru: ['IN-KA', 'Karnataka'], Karnataka: ['IN-KA', 'Karnataka'],
  Hyderabad: ['IN-TG', 'Telangana'], Telangana: ['IN-TG', 'Telangana'], Chennai: ['IN-TN', 'Tamil Nadu'], 'Tamil Nadu': ['IN-TN', 'Tamil Nadu'],
  Kolkata: ['IN-WB', 'West Bengal'], 'West Bengal': ['IN-WB', 'West Bengal'], Ahmedabad: ['IN-GJ', 'Gujarat'], Gujarat: ['IN-GJ', 'Gujarat'],
  Jaipur: ['IN-RJ', 'Rajasthan'], Rajasthan: ['IN-RJ', 'Rajasthan'], Lucknow: ['IN-UP', 'Uttar Pradesh'], 'Uttar Pradesh': ['IN-UP', 'Uttar Pradesh'],
  Kerala: ['IN-KL', 'Kerala'], Bihar: ['IN-BR', 'Bihar'], Punjab: ['IN-PB', 'Punjab'], 'Madhya Pradesh': ['IN-MP', 'Madhya Pradesh'],
  'Andhra Pradesh': ['IN-AP', 'Andhra Pradesh'], Odisha: ['IN-OR', 'Odisha'], Assam: ['IN-AS', 'Assam'], Haryana: ['IN-HR', 'Haryana'],
};
export const trendsGeo = (region: string): [string, string] => GEO[region] || ['IN', 'India'];

export function parseTimeline(raw: unknown, q: string): TrendPoint[] {
  const tl = (raw as { interest_over_time?: { timeline_data?: Record<string, unknown>[] } })?.interest_over_time?.timeline_data;
  if (!Array.isArray(tl)) return [];
  const out: TrendPoint[] = [];
  for (const d of tl) {
    const ts = Number(d?.timestamp);
    const vals = Array.isArray(d?.values) ? (d.values as Record<string, unknown>[]) : [];
    const hit = vals.find((v) => String(v?.query || '').toLowerCase() === q.toLowerCase()) || vals[0];
    const v = Number(hit?.extracted_value ?? hit?.value);
    if (!Number.isFinite(ts) || !Number.isFinite(v)) continue;
    out.push({ t: new Date(ts * 1000).toISOString(), label: String(d?.date || ''), v: Math.max(0, Math.min(100, Math.round(v))), ...(d?.partial_data ? { partial: true } : {}) });
  }
  return out;
}

async function fetchTrends(q: ReportQuery): Promise<TrendsResult> {
  const [geo, geoLabel] = trendsGeo(q.region);
  const u = new URLSearchParams({ engine: 'google_trends', q: q.q, geo, date: 'today 12-m', data_type: 'TIMESERIES', hl: 'en', api_key: process.env.SERPAPI_API_KEY! });
  const res = await fetch('https://serpapi.com/search.json?' + u, { signal: AbortSignal.timeout(25000), cache: 'no-store' });
  if (!res.ok) throw new Error('trends ' + res.status);
  const points = parseTimeline(await res.json(), q.q);
  return { status: points.some((p) => p.v > 0) ? 'ok' : 'empty', points, geo, geoLabel, fetchedAt: new Date().toISOString() };
}

/** Weekly Google Trends interest (0–100) for the last 12 months; kept for a day per topic and place. */
export async function trends(q: ReportQuery): Promise<TrendsResult> {
  const [geo, geoLabel] = trendsGeo(q.region);
  const base = { points: [], geo, geoLabel, fetchedAt: new Date().toISOString() };
  if (!process.env.SERPAPI_API_KEY) return { ...base, status: 'not_connected', message: 'Google Trends is not connected yet.' };
  try {
    return await unstable_cache(() => fetchTrends(q), ['askindia-trends-v1', q.q.toLowerCase(), geo], { revalidate: 86400, tags: ['trends'] })();
  } catch {
    return { ...base, status: 'error', message: 'Google Trends did not answer. Try again in a minute.' };
  }
}
