import { json } from '@/lib/server-utils';
import { allowBurst } from '@/lib/throttle';
import { parseReportQuery } from '@/lib/report/query';
import { market } from '@/lib/report/market';

export const runtime = 'nodejs';
export const maxDuration = 60;

/** GET /api/report/market?q=&region= — published India market size and forecast for the keyword's sector and industry. */
export async function GET(req: Request) {
  const q = parseReportQuery(new URL(req.url).searchParams);
  if (!q) return json({ error: 'Type a topic of at least 2 letters.' }, 400);
  if (!allowBurst(req, 'market', 20)) return json({ error: 'Too many requests in a few minutes. Wait a moment and try again.' }, 429);
  return json(await market(q));
}
