import { adminClient } from '@/lib/supabase/server';
import { cronAllowed, json } from '@/lib/server-utils';
import { emailDigest, runAlert, type AlertRow } from '@/lib/alerts';

export const runtime = 'nodejs';
export const maxDuration = 300;

/** Weekly (vercel.json): checks alerts not run in the last 6 days and emails each user one digest. */
export async function GET(req: Request) {
  if (!cronAllowed(req)) return json({ error: 'Forbidden' }, 403);
  const admin = adminClient();
  if (!admin) return json({ error: 'Database not configured.' }, 501);
  const max = +(process.env.ALERTS_PER_RUN || 40);
  const due = new Date(Date.now() - 6 * 864e5).toISOString();
  const { data: alerts } = await admin.from('alerts').select('id, user_id, keyword, region, lang, source, baseline, last_run_at')
    .or(`last_run_at.is.null,last_run_at.lt.${due}`).order('last_run_at', { ascending: true, nullsFirst: true }).limit(max);
  const byUser = new Map<string, { keyword: string; region: string; added: string[] }[]>();
  let ok = 0, failed = 0;
  for (const a of (alerts || []) as AlertRow[]) {
    try {
      const r = await runAlert(a);
      ok++;
      byUser.set(a.user_id, [...(byUser.get(a.user_id) || []), { keyword: a.keyword, region: a.region, added: r.added }]);
    } catch (e) {
      failed++;
      await admin.from('alerts').update({ last_error: String((e as Error).message || e).slice(0, 200), last_run_at: new Date().toISOString() }).eq('id', a.id);
    }
  }
  let emailed = 0;
  for (const [uid, items] of byUser) {
    const { data: p } = await admin.from('profiles').select('email').eq('id', uid).maybeSingle();
    if (p?.email && (await emailDigest(p.email, items))) emailed++;
  }
  return json({ checked: ok, failed, emailed });
}
