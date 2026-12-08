import { userClient, getViewer } from '@/lib/supabase/server';
import { cleanText, json } from '@/lib/server-utils';

export const runtime = 'nodejs';

async function ctx() { return { viewer: await getViewer(), sb: await userClient() }; }

export async function GET(req: Request) {
  const { viewer, sb } = await ctx();
  if (!sb || !viewer.id) return json({ error: 'Sign in to see your drafts.' }, 401);
  const id = new URL(req.url).searchParams.get('id');
  if (id) {
    const { data } = await sb.from('drafts').select('*').eq('id', id).maybeSingle();
    return data ? json({ draft: data }) : json({ error: 'Draft not found.' }, 404);
  }
  const { data, error } = await sb.from('drafts').select('id, question, format, title, published_url, updated_at').order('updated_at', { ascending: false }).limit(200);
  if (error) return json({ error: 'Could not load drafts.' }, 500);
  return json({ drafts: data });
}

/** Creates a draft, or updates it when an id is given. */
export async function POST(req: Request) {
  const { viewer, sb } = await ctx();
  if (!sb || !viewer.id) return json({ error: 'Sign in to save drafts.' }, 401);
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json({ error: 'Send JSON.' }, 400); }
  const row = {
    question: cleanText(b.question, 200),
    format: cleanText(b.format, 40) || 'Blog article',
    title: cleanText(b.title, 200) || cleanText(b.question, 200) || 'Untitled',
    meta_description: cleanText(b.metaDescription, 300),
    body_md: cleanText(b.body, 60000),
    published_url: cleanText(b.publishedUrl, 400) || null,
    updated_at: new Date().toISOString(),
  };
  if (!row.body_md.trim()) return json({ error: 'The draft is empty.' }, 400);
  if (typeof b.id === 'string' && b.id) {
    const { data, error } = await sb.from('drafts').update(row).eq('id', b.id).select('id');
    if (error || !data?.length) return json({ error: 'Could not save.' }, 500);
    return json({ id: b.id });
  }
  const { data, error } = await sb.from('drafts').insert({ ...row, user_id: viewer.id }).select('id').single();
  if (error) return json({ error: 'Could not save.' }, 500);
  return json({ id: data.id });
}

export async function DELETE(req: Request) {
  const { viewer, sb } = await ctx();
  if (!sb || !viewer.id) return json({ error: 'Sign in first.' }, 401);
  const id = new URL(req.url).searchParams.get('id');
  if (!id) return json({ error: 'Missing id.' }, 400);
  const { error } = await sb.from('drafts').delete().eq('id', id);
  return error ? json({ error: 'Could not delete.' }, 500) : json({ ok: true });
}
