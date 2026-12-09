import { aiDraft } from '@/lib/ai';
import { hasAI } from '@/lib/llm';
import { allowBurst } from '@/lib/throttle';
import { STUDIO_FORMATS as FORMATS, STUDIO_LANGUAGES as LANGUAGES, STUDIO_TONES as TONES } from '@/lib/shared';
import { getViewer } from '@/lib/supabase/server';
import { cleanText, json, useMonthly } from '@/lib/server-utils';
import { complaints } from '@/lib/report/complaints';

export const runtime = 'nodejs';
export const maxDuration = 90;


export async function POST(req: Request) {
  if (!hasAI()) return json({ error: 'No AI writer is connected to Ask India yet.' }, 501);
  const viewer = await getViewer();
  // Free for everyone: signed-in drafts count toward the monthly fair-use limit; everyone is also held to a short burst limit.
  if (!allowBurst(req, 'draft', 8, 10 * 60_000)) return json({ error: 'Too many drafts in a few minutes. Wait a little and try again.' }, 429);
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json({ error: 'Send JSON.' }, 400); }
  const question = cleanText(b.question, 200).trim();
  if (question.length < 4) return json({ error: 'Type the question or topic to answer.' }, 400);
  const format = (FORMATS as readonly string[]).includes(String(b.format)) ? String(b.format) : FORMATS[0];
  const tone = TONES.includes(String(b.tone)) ? String(b.tone) : TONES[0];
  const language = LANGUAGES.includes(String(b.language)) ? String(b.language) : LANGUAGES[0];
  const words = Math.min(2500, Math.max(150, Math.round(+(b.words as number) || 900)));
  const related = Array.isArray(b.related) ? b.related.map((x) => cleanText(x, 140)).filter(Boolean).slice(0, 12) : [];
  const notes = cleanText(b.notes, 600);
  const audience = cleanText(b.audience, 160);
  const topic = cleanText(b.topic, 120).trim();

  let left: number | null;
  try { left = await useMonthly(req, viewer, 'article'); } catch { return json({ error: 'Could not check your monthly limit.' }, 503); }
  if (left === -1) return json({ error: 'You have reached this month’s fair-use limit for drafts. It resets on the 1st.' }, 429);

  // Buyer pain points for the report's keyword (Amazon.in reviews, cached a day) become the piece's hook.
  let painPoints: { topic: string; complaints: number }[] = [];
  let painQuotes: string[] = [];
  if (topic.length >= 2) {
    try {
      const p = await complaints({ q: topic, region: 'All India', lang: 'en' });
      if (p.status === 'ok') {
        painPoints = p.topics.slice(0, 5).map((t) => ({ topic: t.topic, complaints: t.negative }));
        painQuotes = p.complaints.slice(0, 6).map((c) => c.text.slice(0, 220));
      }
    } catch { /* write without them */ }
  }

  try {
    const draft = await aiDraft({ question, format, tone, language, words, related, notes, audience, painPoints, painQuotes, topic });
    return json({ draft, remaining: left });
  } catch (e) {
    console.error('draft failed', e);
    return json({ error: 'The writer did not finish in time. Try again or ask for fewer words.' }, 502);
  }
}
