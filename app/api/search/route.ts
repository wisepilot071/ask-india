import { AI_SOURCE, LANGS, REGIONS, SOURCES, demoData, flatRows, normKeyword, type SearchResponse } from '@/lib/shared';
import { adminClient, getViewer } from '@/lib/supabase/server';
import { json, limitsFor, useMonthly, useQuota } from '@/lib/server-utils';
import { canFetch, fetchFresh, readCache, type Query } from '@/lib/search-core';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json({ error: 'Send JSON.' }, 400); }

  const q: Query = {
    keyword: normKeyword(String(body.keyword || '')),
    region: String(body.region || 'All India'),
    lang: String(body.lang || 'English + Hinglish'),
    source: String(body.source || 'Google'),
  };
  if (q.keyword.length < 2) return json({ error: 'Type a topic of at least 2 letters.' }, 400);
  if (!(REGIONS as readonly string[]).includes(q.region) || !LANGS.some((l) => l.label === q.lang) || !(SOURCES as readonly string[]).includes(q.source)) {
    return json({ error: 'Unknown region, language or source.' }, 400);
  }
  const refresh = body.refresh === true;
  const viewer = await getViewer();
  const limits = limitsFor(viewer.plan);
  if (refresh && !limits.compare) return json({ error: 'Refreshing a search to compare it over time is part of the paid plans.', upgrade: true }, 403);

  const record = async (r: SearchResponse) => {
    const admin = adminClient();
    if (admin && viewer.id && limits.history) {
      await admin.from('search_history').insert({ user_id: viewer.id, keyword: q.keyword, region: q.region, lang: q.lang, source: q.source, data_type: r.dataType, idea_count: flatRows(r.data).length });
    }
    return json(r);
  };

  // 1. Cache: free for everyone, does not use the daily allowance.
  if (!refresh) {
    const hit = await readCache(q);
    if (hit) return record({ ...hit, remaining: null, plan: viewer.plan });
  }

  // 2. No data source configured: example data, no allowance used.
  if (!canFetch(q.source)) {
    if (q.source === AI_SOURCE) return json({ error: 'Questions people ask AI need an Anthropic API key on the server.' }, 501);
    const r: SearchResponse = { data: demoData(q.keyword, q.region, q.source), dataType: 'demo', cached: false, fetchedAt: new Date().toISOString(), diff: null, remaining: null, plan: viewer.plan, note: 'Example data: add DataForSEO keys for real search volumes.' };
    return json(r);
  }

  // 3. Allowances.
  if (q.source === AI_SOURCE) {
    if (!viewer.id) return json({ error: 'Sign in to see what people ask AI assistants.', limit: true, plan: viewer.plan }, 401);
    let left: number | null;
    try { left = await useMonthly(req, viewer, 'ai-source'); } catch { return json({ error: 'Could not check your monthly limit. Try again.' }, 503); }
    if (left === -1) return json({ error: 'You have used this month’s AI-assistant questions. Upgrade for more.', limit: true, plan: viewer.plan }, 429);
  }
  let remaining: number | null;
  try { remaining = await useQuota(req, viewer, 'search'); } catch { return json({ error: 'Could not check your daily limit. Try again.' }, 503); }
  if (remaining === -1) {
    const msg = viewer.plan === 'anon' ? 'You have used today’s free searches. Sign in for more.' : viewer.plan === 'free' ? 'You have used today’s searches. Upgrade for more, or come back tomorrow.' : 'Daily limit reached. It resets at midnight IST.';
    return json({ error: msg, limit: true, plan: viewer.plan }, 429);
  }

  // 4. Fetch, compare with the last snapshot, store.
  try {
    const r = await fetchFresh(q);
    return record({ ...r, remaining, plan: viewer.plan });
  } catch (e) {
    console.error('search failed', e);
    return json({ error: 'Data sources are not responding. Try again in a minute.' }, 502);
  }
}
