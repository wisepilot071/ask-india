import { userClient, getViewer } from '@/lib/supabase/server';
import { json } from '@/lib/server-utils';

export const runtime = 'nodejs';

export async function GET() {
  const viewer = await getViewer(); const sb = await userClient();
  if (!sb || !viewer.id) return json({ error: 'Sign in to see your search history.' }, 401);
  const { data, error } = await sb.from('search_history').select('id, keyword, region, lang, source, data_type, idea_count, created_at')
    .order('created_at', { ascending: false }).limit(300);
  if (error) return json({ error: 'Could not load history.' }, 500);
  return json({ history: data });
}

/** ?id=123 deletes one entry; no id clears all of the user's history. */
export async function DELETE(req: Request) {
  const viewer = await getViewer(); const sb = await userClient();
  if (!sb || !viewer.id) return json({ error: 'Sign in first.' }, 401);
  const id = new URL(req.url).searchParams.get('id');
  const q = sb.from('search_history').delete();
  const { error } = id ? await q.eq('id', +id) : await q.eq('user_id', viewer.id);
  return error ? json({ error: 'Could not delete.' }, 500) : json({ ok: true });
}
