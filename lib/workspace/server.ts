import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getViewer, hasSupabase, userClient } from '../supabase/server';
import { json } from '../server-utils';
import type { ProjectDetail, ProjectSummary, Role } from './types';

export const NO_DB = 'Saving research needs the Ask India database, which is not connected on this server.';

/** The signed-in user's database session, or a ready-made error response. Row level security does the access checks. */
export async function session(): Promise<{ sb: SupabaseClient; uid: string } | { error: Response }> {
  if (!hasSupabase()) return { error: json({ error: NO_DB, kind: 'not_configured' }, 503) };
  const [viewer, sb] = await Promise.all([getViewer(), userClient()]);
  if (!sb || !viewer.id) return { error: json({ error: 'Sign in to save research to a project.', kind: 'signed_out' }, 401) };
  return { sb, uid: viewer.id };
}

export const isUuid = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

/** Trimmed text with control characters removed, or null when empty. */
export function text(v: unknown, max: number): string | null {
  if (typeof v !== 'string') return null;
  // eslint-disable-next-line no-control-regex
  const s = v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
  return s ? s.slice(0, max) : null;
}

export async function listProjects(sb: SupabaseClient, uid: string): Promise<ProjectSummary[]> {
  const { data, error } = await sb.from('research_members')
    .select('role, research_projects (id, title, question, method, updated_at, created_at)')
    .eq('user_id', uid);
  if (error) throw new Error('list failed');
  type Row = { role: Role; research_projects: Omit<ProjectSummary, 'role'> | Omit<ProjectSummary, 'role'>[] | null };
  return ((data || []) as unknown as Row[])
    .map((r) => ({ p: Array.isArray(r.research_projects) ? r.research_projects[0] : r.research_projects, role: r.role }))
    .filter((r): r is { p: Omit<ProjectSummary, 'role'>; role: Role } => !!r.p)
    .map(({ p, role }) => ({ ...p, role }))
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
}

/** Full project, or null when it does not exist or the user is not a member (the two look the same on purpose). */
export async function loadProject(sb: SupabaseClient, uid: string, id: string): Promise<ProjectDetail | null> {
  const [p, m, q, s, e, n] = await Promise.all([
    sb.from('research_projects').select('id, title, question, method, updated_at, created_at').eq('id', id).maybeSingle(),
    sb.from('research_members').select('role').eq('project_id', id).eq('user_id', uid).maybeSingle(),
    sb.from('research_questions').select('id, text, origin, created_at').eq('project_id', id).order('created_at'),
    sb.from('research_sources').select('id, source_key, doi, title, year, access, record, screening, screening_reason, saved_at').eq('project_id', id).order('saved_at'),
    sb.from('research_evidence').select('id, source_id, question_id, claim, excerpt, excerpt_from, kind, relation, locator, review, created_at').eq('project_id', id).order('created_at'),
    sb.from('research_notes').select('id, body, created_at').eq('project_id', id).order('created_at'),
  ]);
  if (p.error || q.error || s.error || e.error || n.error) throw new Error('load failed');
  if (!p.data || !m.data) return null;
  return {
    project: { ...(p.data as Omit<ProjectSummary, 'role'>), role: m.data.role as Role },
    questions: q.data as ProjectDetail['questions'],
    sources: s.data as ProjectDetail['sources'],
    evidence: e.data as ProjectDetail['evidence'],
    notes: n.data as ProjectDetail['notes'],
  };
}

export async function roleIn(sb: SupabaseClient, uid: string, id: string): Promise<Role | null> {
  const { data } = await sb.from('research_members').select('role').eq('project_id', id).eq('user_id', uid).maybeSingle();
  return (data?.role as Role) ?? null;
}
