import { json } from '@/lib/server-utils';
import { allowBurst } from '@/lib/throttle';
import { WikiError, articleViews, resolveArticle, searchArticles } from '@/lib/wikipedia';

export const runtime = 'nodejs';
export const maxDuration = 20;

/**
 * GET /api/wikipedia?q=toys&ed=en             -> candidate articles (the student must pick one)
 * GET /api/wikipedia?title=Toy&ed=en&days=90  -> daily views for that article
 */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const ed = (u.searchParams.get('ed') || 'en').slice(0, 5);
  if (!allowBurst(req, 'wiki', 60)) return json({ error: 'Too many requests in a few minutes. Wait a moment.' }, 429);
  try {
    const title = u.searchParams.get('title');
    if (title) {
      const days = Math.min(Math.max(parseInt(u.searchParams.get('days') || '90', 10) || 90, 7), 366);
      const a = await resolveArticle(title.slice(0, 300), ed);
      return json(await articleViews(a, days));
    }
    const q = (u.searchParams.get('q') || '').trim().slice(0, 100);
    if (q.length < 2) return json({ error: 'Type a topic.' }, 400);
    return json({ candidates: await searchArticles(q, ed) });
  } catch (e) {
    if (e instanceof WikiError) return json({ error: e.message, kind: e.kind }, e.kind === 'not_found' ? 404 : e.kind === 'bad_request' ? 400 : e.kind === 'rate_limited' ? 429 : 502);
    console.error('wikipedia failed', e instanceof Error ? e.message : 'unknown');
    return json({ error: 'Wikipedia could not be reached. Try again in a minute.' }, 502);
  }
}
