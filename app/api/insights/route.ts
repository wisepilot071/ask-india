import { aiInsights, hasAnthropic } from '@/lib/ai';
import { getViewer } from '@/lib/supabase/server';
import { cleanText, json, useQuota } from '@/lib/server-utils';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(req: Request) {
  if (!hasAnthropic()) return json({ error: 'AI insights need an Anthropic API key on the server.' }, 501);
  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json({ error: 'Send JSON.' }, 400); }
  const rows = Array.isArray(body.rows) ? body.rows.slice(0, 80).map((r: Record<string, unknown>) => ({ q: cleanText(r.q, 140), v: Math.max(0, +(r.v as number) || 0), intent: cleanText(r.intent, 10) })).filter((r) => r.q) : [];
  if (!rows.length) return json({ error: 'Run a search first.' }, 400);

  const viewer = await getViewer();
  let remaining: number | null;
  try { remaining = await useQuota(req, viewer, 'insight'); } catch { return json({ error: 'Could not check your daily limit.' }, 503); }
  if (remaining === -1) {
    return json({ error: viewer.plan === 'anon' ? 'Sign in free to get AI insights.' : 'You have reached today’s fair-use limit for AI insights. Try again tomorrow.', limit: true, plan: viewer.plan }, 429);
  }

  try {
    const insights = await aiInsights(cleanText(body.keyword, 60), cleanText(body.region, 40), cleanText(body.source, 30), rows, body.dataType === 'live');
    return json({ insights, remaining });
  } catch (e) {
    console.error('insights failed', e);
    return json({ error: 'The AI did not answer in time. Try again.' }, 502);
  }
}
