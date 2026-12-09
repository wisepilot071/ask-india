import { json } from '@/lib/server-utils';
import { allowBurst } from '@/lib/throttle';
import { parseReportQuery } from '@/lib/report/query';
import { amazonSnapshot } from '@/lib/report/amazon';

export const runtime = 'nodejs';
export const maxDuration = 60;

/** GET /api/report/amazon?q=&region= — Amazon.in first-page snapshot for the keyword. */
export async function GET(req: Request) {
  const q = parseReportQuery(new URL(req.url).searchParams);
  if (!q) return json({ error: 'Type a topic of at least 2 letters.' }, 400);
  if (!allowBurst(req, 'amazon', 20)) return json({ error: 'Too many requests in a few minutes. Wait a moment and try again.' }, 429);
  return json(await amazonSnapshot(q));
}
