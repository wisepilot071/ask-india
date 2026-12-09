import { json } from '@/lib/server-utils';
import { allowBurst } from '@/lib/throttle';
import { parseReportQuery } from '@/lib/report/query';
import { topProducts } from '@/lib/report/products';

export const runtime = 'nodejs';
export const maxDuration = 90;

/** GET /api/report/products?q=&region= — popular products in India for a topic, found with a web search. */
export async function GET(req: Request) {
  const q = parseReportQuery(new URL(req.url).searchParams);
  if (!q) return json({ error: 'Type a topic of at least 2 letters.' }, 400);
  if (!allowBurst(req, 'products', 12)) return json({ error: 'Too many product searches in a few minutes. Wait a moment and try again.' }, 429);
  return json(await topProducts(q));
}
