import { json } from '@/lib/server-utils';
import { allowBurst } from '@/lib/throttle';
import { parseReportQuery } from '@/lib/report/query';
import { complaints } from '@/lib/report/complaints';

export const runtime = 'nodejs';
export const maxDuration = 60;

/** GET /api/report/pain-points?q=&region= — pain points buyers raise in Amazon.in reviews for the keyword's top products. */
export async function GET(req: Request) {
  const q = parseReportQuery(new URL(req.url).searchParams);
  if (!q) return json({ error: 'Type a topic of at least 2 letters.' }, 400);
  if (!allowBurst(req, 'pain', 20)) return json({ error: 'Too many requests in a few minutes. Wait a moment and try again.' }, 429);
  return json(await complaints(q));
}
