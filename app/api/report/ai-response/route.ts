import { json, cleanText } from '@/lib/server-utils';
import { allowBurst } from '@/lib/throttle';
import { hasAI, LlmError } from '@/lib/llm';
import { aiResponse } from '@/lib/report/ai-response';
import { REGIONS } from '@/lib/shared';

export const runtime = 'nodejs';
export const maxDuration = 90;

/** POST /api/report/ai-response {prompt, region} — asks the AI model the prompt and checks the answer for brands and tone. */
export async function POST(req: Request) {
  if (!hasAI()) return json({ error: 'No AI model is connected to Ask India yet.' }, 501);
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json({ error: 'Send JSON.' }, 400); }
  const prompt = cleanText(b.prompt, 400).replace(/\s+/g, ' ').trim();
  if (prompt.length < 8) return json({ error: 'The prompt is too short.' }, 400);
  const region = (REGIONS as readonly string[]).includes(String(b.region)) ? String(b.region) : 'All India';
  if (!allowBurst(req, 'ai-response', 15)) return json({ error: 'Too many AI answers in a few minutes. Wait a moment and try again.' }, 429);
  try {
    return json(await aiResponse(prompt, region === 'All India' ? 'India' : `${region}, India`));
  } catch (e) {
    console.error('ai-response failed', e);
    if (e instanceof LlmError && e.kind === 'rate_limited') return json({ error: 'The AI model is busy. Try again in a minute.' }, 429);
    return json({ error: 'The AI model could not answer right now. Try again.' }, 502);
  }
}
