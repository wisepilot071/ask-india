import { userClient, getViewer } from '@/lib/supabase/server';
import { cleanText, json, limitsFor } from '@/lib/server-utils';

export const runtime = 'nodejs';

const LIST_COLS = 'id, name, keyword, region, lang, source, data_type, created_at, updated_at, folder_id, team_id, user_id';

async function ctx() {
  const viewer = await getViewer();
  const sb = await userClient();
  return { viewer, sb };
}

function cleanHidden(h: unknown) {
  if (!h || typeof h !== 'object') return null;
  const o = h as { mods?: unknown; queries?: unknown };
  const arr = (x: unknown, n: number) => (Array.isArray(x) ? x.filter((s) => typeof s === 'string').map((s) => s.slice(0, 160)).slice(0, n) : []);
  return { mods: arr(o.mods, 200), queries: arr(o.queries, 2000) };
}
const uuidOrNull = (v: unknown) => (typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v) ? v : null);

export async function GET(req: Request) {
  const { viewer, sb } = await ctx();
  if (!sb || !viewer.id) return json({ error: 'Sign in to see saved projects.' }, 401);
  const id = new URL(req.url).searchParams.get('id');
  if (id) {
    const { data, error } = await sb.from('projects').select('*').eq('id', id).maybeSingle();
    if (error || !data) return json({ error: 'Project not found.' }, 404);
    return json({ project: data, mine: data.user_id === viewer.id });
  }
  const [{ data, error }, { data: folders }, { data: teams }] = await Promise.all([
    sb.from('projects').select(LIST_COLS).order('updated_at', { ascending: false }).limit(500),
    sb.from('folders').select('id, name, created_at').order('name'),
    sb.from('teams').select('id, name, owner_id'),
  ]);
  if (error) return json({ error: 'Could not load projects.' }, 500);
  return json({ projects: data, folders: folders || [], teams: teams || [], limits: limitsFor(viewer.plan), me: viewer.id });
}

export async function POST(req: Request) {
  const { viewer, sb } = await ctx();
  if (!sb || !viewer.id) return json({ error: 'Sign in to save projects.' }, 401);
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json({ error: 'Send JSON.' }, 400); }
  if (!b.data || typeof b.data !== 'object') return json({ error: 'Nothing to save.' }, 400);
  if (JSON.stringify(b.data).length > 1_200_000) return json({ error: 'Project is too large.' }, 413);
  const lim = limitsFor(viewer.plan);
  const { count } = await sb.from('projects').select('id', { count: 'exact', head: true }).eq('user_id', viewer.id);
  if ((count || 0) >= lim.projects) return json({ error: `Your plan keeps ${lim.projects} projects. Delete one or upgrade.`, upgrade: true }, 403);
  const row = {
    user_id: viewer.id,
    name: cleanText(b.name, 80) || cleanText(b.keyword, 60),
    keyword: cleanText(b.keyword, 60),
    region: cleanText(b.region, 40),
    lang: cleanText(b.lang, 40),
    source: cleanText(b.source, 30),
    data: b.data,
    data_type: cleanText(b.dataType, 10) || 'demo',
    insights: b.insights && typeof b.insights === 'object' ? b.insights : null,
    hidden: cleanHidden(b.hidden),
    folder_id: uuidOrNull(b.folderId),
    team_id: uuidOrNull(b.teamId),
    fetched_at: typeof b.fetchedAt === 'string' ? b.fetchedAt : new Date().toISOString(),
  };
  const { data, error } = await sb.from('projects').insert(row).select('id').single();
  if (error) return json({ error: row.team_id ? 'Could not save to that team.' : 'Could not save the project.' }, 500);
  return json({ id: data.id });
}

/** Rename, move to a folder or team, or replace the data after a refresh. */
export async function PATCH(req: Request) {
  const { viewer, sb } = await ctx();
  if (!sb || !viewer.id) return json({ error: 'Sign in first.' }, 401);
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json({ error: 'Send JSON.' }, 400); }
  const id = uuidOrNull(b.id);
  if (!id) return json({ error: 'Missing project id.' }, 400);
  const up: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if ('name' in b) { const n = cleanText(b.name, 80).trim(); if (!n) return json({ error: 'Name cannot be empty.' }, 400); up.name = n; }
  if ('folderId' in b) up.folder_id = uuidOrNull(b.folderId);
  if ('teamId' in b) up.team_id = uuidOrNull(b.teamId);
  if ('hidden' in b) up.hidden = cleanHidden(b.hidden);
  if ('insights' in b) up.insights = b.insights && typeof b.insights === 'object' ? b.insights : null;
  if ('data' in b) {
    if (!b.data || typeof b.data !== 'object' || JSON.stringify(b.data).length > 1_200_000) return json({ error: 'Invalid data.' }, 400);
    up.data = b.data; up.data_type = cleanText(b.dataType, 10) || 'demo';
    up.fetched_at = typeof b.fetchedAt === 'string' ? b.fetchedAt : new Date().toISOString();
  }
  const { data, error } = await sb.from('projects').update(up).eq('id', id).select('id');
  if (error || !data?.length) return json({ error: 'Could not update the project.' }, error ? 500 : 404);
  return json({ ok: true });
}

export async function DELETE(req: Request) {
  const { viewer, sb } = await ctx();
  if (!sb || !viewer.id) return json({ error: 'Sign in first.' }, 401);
  const id = new URL(req.url).searchParams.get('id');
  if (!id) return json({ error: 'Missing project id.' }, 400);
  const { data, error } = await sb.from('projects').delete().eq('id', id).select('id');
  if (error) return json({ error: 'Could not delete.' }, 500);
  if (!data?.length) return json({ error: 'Only the person who saved a project can delete it.' }, 403);
  return json({ ok: true });
}
