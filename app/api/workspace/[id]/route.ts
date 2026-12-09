import { json } from '@/lib/server-utils';
import { isUuid, loadProject, session, text } from '@/lib/workspace/server';
import { METHODS } from '@/lib/workspace/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };
const NOT_FOUND = () => json({ error: 'This project does not exist, or you do not have access to it.' }, 404);

/** GET /api/workspace/:id: the project with its questions, sources, evidence and notes. */
export async function GET(_req: Request, { params }: Ctx) {
  const { id } = await params;
  if (!isUuid(id)) return NOT_FOUND();
  const s = await session();
  if ('error' in s) return s.error;
  try {
    const d = await loadProject(s.sb, s.uid, id);
    return d ? json(d) : NOT_FOUND();
  } catch {
    return json({ error: 'Could not load the project. Try again.' }, 500);
  }
}

/** PATCH /api/workspace/:id { title?, question?, method? }: owners and editors only (enforced by the database). */
export async function PATCH(req: Request, { params }: Ctx) {
  const { id } = await params;
  if (!isUuid(id)) return NOT_FOUND();
  const s = await session();
  if ('error' in s) return s.error;
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json({ error: 'Send JSON.' }, 400); }
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if ('title' in b) { const t = text(b.title, 160); if (!t) return json({ error: 'The project needs a name.' }, 400); patch.title = t; }
  if ('question' in b) patch.question = text(b.question, 600);
  if ('method' in b) { if (!METHODS.some((m) => m.id === b.method)) return json({ error: 'Unknown method.' }, 400); patch.method = b.method; }
  const { data, error } = await s.sb.from('research_projects').update(patch).eq('id', id).select('id');
  if (error) return json({ error: 'Could not save. Try again.' }, 500);
  if (!data?.length) return json({ error: 'You can view this project but not change it.' }, 403);
  return json({ ok: true });
}

/** DELETE /api/workspace/:id: owner only. Removes everything saved in the project. */
export async function DELETE(_req: Request, { params }: Ctx) {
  const { id } = await params;
  if (!isUuid(id)) return NOT_FOUND();
  const s = await session();
  if ('error' in s) return s.error;
  const { data, error } = await s.sb.from('research_projects').delete().eq('id', id).select('id');
  if (error) return json({ error: 'Could not delete. Try again.' }, 500);
  if (!data?.length) return json({ error: 'Only the project owner can delete it.' }, 403);
  return json({ ok: true });
}
