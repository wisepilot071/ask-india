import { userClient, getViewer } from '@/lib/supabase/server';
import { cleanText, json, limitsFor } from '@/lib/server-utils';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  const viewer = await getViewer(); const sb = await userClient();
  if (!sb || !viewer.id) return json({ error: 'Sign in first.' }, 401);
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json({ error: 'Send JSON.' }, 400); }
  const name = cleanText(b.name, 60).trim();
  if (!name) return json({ error: 'Give the folder a name.' }, 400);
  const lim = limitsFor(viewer.plan).folders;
  const { count } = await sb.from('folders').select('id', { count: 'exact', head: true });
  if ((count || 0) >= lim) return json({ error: `Your plan has ${lim} folder${lim === 1 ? '' : 's'}. Upgrade for more.`, upgrade: true }, 403);
  const { data, error } = await sb.from('folders').insert({ user_id: viewer.id, name }).select('id, name, created_at').single();
  if (error) return json({ error: 'Could not create the folder.' }, 500);
  return json({ folder: data });
}

export async function PATCH(req: Request) {
  const viewer = await getViewer(); const sb = await userClient();
  if (!sb || !viewer.id) return json({ error: 'Sign in first.' }, 401);
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json({ error: 'Send JSON.' }, 400); }
  const name = cleanText(b.name, 60).trim();
  if (!name || typeof b.id !== 'string') return json({ error: 'Missing name.' }, 400);
  const { error } = await sb.from('folders').update({ name }).eq('id', b.id);
  return error ? json({ error: 'Could not rename.' }, 500) : json({ ok: true });
}

/** Deletes a folder; its projects stay and move to "No folder". */
export async function DELETE(req: Request) {
  const viewer = await getViewer(); const sb = await userClient();
  if (!sb || !viewer.id) return json({ error: 'Sign in first.' }, 401);
  const id = new URL(req.url).searchParams.get('id');
  if (!id) return json({ error: 'Missing id.' }, 400);
  const { error } = await sb.from('folders').delete().eq('id', id);
  return error ? json({ error: 'Could not delete.' }, 500) : json({ ok: true });
}
