import { adminClient, getViewer } from '@/lib/supabase/server';
import { cleanText, escHtml, json, limitsFor, sendEmail, siteUrl } from '@/lib/server-utils';

export const runtime = 'nodejs';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function setup() {
  const viewer = await getViewer();
  const admin = adminClient();
  return { viewer, admin };
}

/** Teams the viewer owns or belongs to, their members, and invites waiting for the viewer's email. */
export async function GET() {
  const { viewer, admin } = await setup();
  if (!admin || !viewer.id) return json({ error: 'Sign in to use team workspaces.' }, 401);
  const email = (viewer.email || '').toLowerCase();
  const { data: mine } = await admin.from('team_members').select('team_id, role, status').eq('user_id', viewer.id).eq('status', 'active');
  const ids = (mine || []).map((m) => m.team_id);
  const { data: teams } = ids.length ? await admin.from('teams').select('id, name, owner_id, created_at').in('id', ids) : { data: [] };
  const { data: members } = ids.length ? await admin.from('team_members').select('id, team_id, email, role, status, user_id').in('team_id', ids).order('created_at') : { data: [] };
  const { data: invites } = email ? await admin.from('team_members').select('team_id, teams(name)').eq('email', email).eq('status', 'invited') : { data: [] };
  return json({
    me: viewer.id,
    seats: limitsFor(viewer.plan).seats,
    teams: (teams || []).map((t) => ({ ...t, owner: t.owner_id === viewer.id, members: (members || []).filter((m) => m.team_id === t.id) })),
    invites: (invites || []).map((i) => ({ teamId: i.team_id, name: (i.teams as unknown as { name?: string } | null)?.name || 'A team' })),
  });
}

export async function POST(req: Request) {
  const { viewer, admin } = await setup();
  if (!admin || !viewer.id) return json({ error: 'Sign in to use team workspaces.' }, 401);
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json({ error: 'Send JSON.' }, 400); }
  const action = String(b.action || '');
  const email = (viewer.email || '').toLowerCase();
  const teamId = typeof b.teamId === 'string' ? b.teamId : '';

  if (action === 'create') {
    const seats = limitsFor(viewer.plan).seats;
    if (seats < 2) return json({ error: 'Team workspaces come with the Growth and Business plans.', upgrade: true }, 403);
    const name = cleanText(b.name, 60).trim() || 'My team';
    const { count } = await admin.from('teams').select('id', { count: 'exact', head: true }).eq('owner_id', viewer.id);
    if ((count || 0) >= 5) return json({ error: 'You can own up to 5 teams.' }, 403);
    const { data: t, error } = await admin.from('teams').insert({ owner_id: viewer.id, name }).select('id').single();
    if (error) return json({ error: 'Could not create the team.' }, 500);
    await admin.from('team_members').insert({ team_id: t.id, user_id: viewer.id, email, role: 'owner', status: 'active' });
    return json({ id: t.id });
  }

  if (!teamId) return json({ error: 'Missing team.' }, 400);
  const { data: team } = await admin.from('teams').select('id, name, owner_id').eq('id', teamId).maybeSingle();
  if (!team) return json({ error: 'Team not found.' }, 404);

  if (action === 'invite') {
    if (team.owner_id !== viewer.id) return json({ error: 'Only the team owner can invite people.' }, 403);
    const to = cleanText(b.email, 120).trim().toLowerCase();
    if (!EMAIL.test(to)) return json({ error: 'Enter a valid email address.' }, 400);
    const seats = limitsFor(viewer.plan).seats;
    const { count } = await admin.from('team_members').select('id', { count: 'exact', head: true }).eq('team_id', teamId);
    if ((count || 0) >= seats) return json({ error: `Your plan has ${seats} seats, and they are all in use.`, upgrade: true }, 403);
    const { error } = await admin.from('team_members').insert({ team_id: teamId, email: to, role: 'member', status: 'invited' });
    if (error) return json({ error: error.code === '23505' ? 'That person is already in or invited to this team.' : 'Could not invite.' }, error.code === '23505' ? 409 : 500);
    const link = `${siteUrl()}/team`;
    const sent = await sendEmail(to, `You're invited to “${team.name}” on Khojbin`,
      `<div style="font-family:Arial,sans-serif"><p>${escHtml(email || 'A Khojbin user')} invited you to the team <b>${escHtml(team.name)}</b> on Khojbin, a tool for researching what India searches.</p><p><a href="${link}">Sign in with this email address and accept the invite</a>.</p></div>`);
    return json({ ok: true, emailed: sent, link });
  }

  if (action === 'accept' || action === 'decline') {
    if (!email) return json({ error: 'Your account has no email address.' }, 400);
    const q = admin.from('team_members');
    const { data, error } = action === 'accept'
      ? await q.update({ status: 'active', user_id: viewer.id }).eq('team_id', teamId).eq('email', email).eq('status', 'invited').select('id')
      : await q.delete().eq('team_id', teamId).eq('email', email).eq('status', 'invited').select('id');
    if (error || !data?.length) return json({ error: 'That invite is no longer open.' }, 404);
    return json({ ok: true });
  }

  if (action === 'leave') {
    if (team.owner_id === viewer.id) return json({ error: 'Owners delete the team instead of leaving it.' }, 400);
    await admin.from('team_members').delete().eq('team_id', teamId).eq('user_id', viewer.id);
    return json({ ok: true });
  }

  if (action === 'rename') {
    if (team.owner_id !== viewer.id) return json({ error: 'Only the owner can rename the team.' }, 403);
    const name = cleanText(b.name, 60).trim();
    if (!name) return json({ error: 'Name cannot be empty.' }, 400);
    await admin.from('teams').update({ name }).eq('id', teamId);
    return json({ ok: true });
  }
  return json({ error: 'Unknown action.' }, 400);
}

/** ?teamId=…&memberId=… removes a member (owner only); ?teamId=… alone deletes the team (owner only). */
export async function DELETE(req: Request) {
  const { viewer, admin } = await setup();
  if (!admin || !viewer.id) return json({ error: 'Sign in first.' }, 401);
  const p = new URL(req.url).searchParams;
  const teamId = p.get('teamId'), memberId = p.get('memberId');
  if (!teamId) return json({ error: 'Missing team.' }, 400);
  const { data: team } = await admin.from('teams').select('owner_id').eq('id', teamId).maybeSingle();
  if (!team || team.owner_id !== viewer.id) return json({ error: 'Only the team owner can do that.' }, 403);
  if (memberId) {
    const { data: m } = await admin.from('team_members').select('role').eq('id', +memberId).eq('team_id', teamId).maybeSingle();
    if (!m) return json({ error: 'Member not found.' }, 404);
    if (m.role === 'owner') return json({ error: 'The owner cannot be removed.' }, 400);
    await admin.from('team_members').delete().eq('id', +memberId);
    return json({ ok: true });
  }
  await admin.from('teams').delete().eq('id', teamId);
  return json({ ok: true });
}
