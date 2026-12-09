import { json } from '@/lib/server-utils';
import { allowBurst } from '@/lib/throttle';
import { parseReportQuery } from '@/lib/report/query';
import { trends } from '@/lib/report/trends';

export const runtime = 'nodejs';
export const maxDuration = 60;

/** GET /api/report/trends?q=&region= — weekly Google Trends interest in India for the last 12 months. */
export async function GET(req: Request) {
  const q = parseReportQuery(new URL(req.url).searchParams);
  if (!q) return json({ error: 'Type a topic of at least 2 letters.' }, 400);
  if (!allowBurst(req, 'trends', 20)) return json({ error: 'Too many requests in a few minutes. Wait a moment and try again.' }, 429);
  return json(await trends(q));
}
