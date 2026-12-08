import { LANGS, REGIONS, SOURCES, normKeyword } from '@/lib/shared';
import { adminClient, getViewer, userClient } from '@/lib/supabase/server';
import { hasEmail, json, limitsFor } from '@/lib/server-utils';
import { baselineFor } from '@/lib/alerts';

export const runtime = 'nodejs';

export async function GET() {
  const viewer = await getViewer(); const sb = await userClient();
  if (!sb || !viewer.id) return json({ error: 'Sign in to set up listening alerts.' }, 401);
  const { data, error } = await sb.from('alerts').select('id, keyword, region, lang, source, last_new, last_run_at, last_error, created_at').order('created_at', { ascending: false });
  if (error) return json({ error: 'Could not load alerts.' }, 500);
  return json({ alerts: data, limit: limitsFor(viewer.plan).alerts, email: hasEmail(), to: viewer.email });
}

export async function POST(req: Request) {
  const viewer = await getViewer(); const sb = await userClient(); const admin = adminClient();
  if (!sb || !admin || !viewer.id) return json({ error: 'Sign in to set up listening alerts.' }, 401);
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json({ error: 'Send JSON.' }, 400); }
  const keyword = normKeyword(String(b.keyword || ''));
  const region = String(b.region || 'All India'), lang = String(b.lang || LANGS[0].label), source = String(b.source || 'Google');
  if (keyword.length < 2) return json({ error: 'Type a topic of at least 2 letters.' }, 400);
  if (!(REGIONS as readonly string[]).includes(region) || !LANGS.some((l) => l.label === lang) || !(SOURCES as readonly string[]).includes(source)) {
    return json({ error: 'Unknown region, language or source.' }, 400);
  }
  const lim = limitsFor(viewer.plan).alerts;
  const { count } = await sb.from('alerts').select('id', { count: 'exact', head: true });
  if ((count || 0) >= lim) return json({ error: `Your plan tracks ${lim} topic${lim === 1 ? '' : 's'}. Remove one or upgrade.`, upgrade: true }, 403);
  const baseline = await baselineFor({ keyword, region, lang, source });
  const { data, error } = await admin.from('alerts').insert({ user_id: viewer.id, keyword, region, lang, source, baseline }).select('id').single();
  if (error) {
    const dup = error.code === '23505';
    return json({ error: dup ? 'You already track that topic.' : 'Could not create the alert.' }, dup ? 409 : 500);
  }
  return json({ id: data.id });
}

export async function DELETE(req: Request) {
  const viewer = await getViewer(); const sb = await userClient();
  if (!sb || !viewer.id) return json({ error: 'Sign in first.' }, 401);
  const id = new URL(req.url).searchParams.get('id');
  if (!id) return json({ error: 'Missing id.' }, 400);
  const { error } = await sb.from('alerts').delete().eq('id', id);
  return error ? json({ error: 'Could not delete.' }, 500) : json({ ok: true });
}
