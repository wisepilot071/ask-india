import { adminClient } from '@/lib/supabase/server';
import { cronAllowed, json } from '@/lib/server-utils';
import { RESEARCH_QUERY, allBrands } from '@/lib/research';
import { cacheDays, cacheKey, canFetch, fetchFresh } from '@/lib/search-core';
import { normKeyword } from '@/lib/shared';

export const runtime = 'nodejs';
export const maxDuration = 300;

/**
 * Daily (vercel.json): refreshes the research index a few brands at a time, oldest first, and prunes old snapshots.
 * RESEARCH_WARM_PER_RUN controls spend (default 0 = off). Each brand costs one full search.
 */
export async function GET(req: Request) {
  if (!cronAllowed(req)) return json({ error: 'Forbidden' }, 403);
  const admin = adminClient();
  if (!admin) return json({ error: 'Database not configured.' }, 501);

  // Keep a year of snapshots per search, and always the latest one.
  const cutoff = new Date(Date.now() - 400 * 864e5).toISOString();
  await admin.from('search_snapshots').delete().lt('created_at', cutoff);

  const per = +(process.env.RESEARCH_WARM_PER_RUN || 0);
  if (per <= 0 || !canFetch(RESEARCH_QUERY.source)) return json({ warmed: 0, note: 'Research warming is off (RESEARCH_WARM_PER_RUN=0 or no data keys).' });

  const brands = allBrands().map((b) => ({ ...b, q: { keyword: normKeyword(b.keyword), ...RESEARCH_QUERY } }));
  const keys = brands.map((b) => cacheKey(b.q));
  const { data: cached } = await admin.from('search_cache').select('key, created_at').in('key', keys);
  const age = new Map((cached || []).map((c) => [c.key, new Date(c.created_at).getTime()]));
  const stale = Date.now() - cacheDays() * 864e5;
  const todo = brands.filter((b) => (age.get(cacheKey(b.q)) ?? 0) < stale)
    .sort((a, b) => (age.get(cacheKey(a.q)) ?? 0) - (age.get(cacheKey(b.q)) ?? 0)).slice(0, per);
  let warmed = 0;
  for (const b of todo) {
    try { await fetchFresh(b.q); warmed++; } catch (e) { console.error('warm failed', b.keyword, e); }
  }
  return json({ warmed, remaining: Math.max(0, brands.filter((b) => (age.get(cacheKey(b.q)) ?? 0) < stale).length - warmed) });
}
