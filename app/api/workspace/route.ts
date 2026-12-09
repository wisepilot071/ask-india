import { json } from '@/lib/server-utils';
import { allowBurst } from '@/lib/throttle';
import { listProjects, session, text } from '@/lib/workspace/server';
import { METHODS, type Method } from '@/lib/workspace/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** GET /api/workspace: the signed-in user's research projects. */
export async function GET() {
  const s = await session();
  if ('error' in s) return s.error;
  try {
    return json({ projects: await listProjects(s.sb, s.uid) });
  } catch {
    return json({ error: 'Could not load your projects. Try again.' }, 500);
  }
}

/** POST /api/workspace { title, question?, method? }: creates a project owned by the user. */
export async function POST(req: Request) {
  const s = await session();
  if ('error' in s) return s.error;
  if (!allowBurst(req, 'ws-create', 20, 10 * 60_000)) return json({ error: 'Too many new projects in a few minutes. Wait a moment.' }, 429);
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json({ error: 'Send JSON.' }, 400); }
  const title = text(b.title, 160);
  if (!title) return json({ error: 'Give the project a name.' }, 400);
  const method: Method = METHODS.some((m) => m.id === b.method) ? (b.method as Method) : 'literature_review';
  const { data, error } = await s.sb.from('research_projects')
    .insert({ owner_id: s.uid, title, question: text(b.question, 600), method })
    .select('id').single();
  if (error || !data) return json({ error: 'Could not create the project. Try again.' }, 500);
  return json({ id: data.id }, 201);
}
