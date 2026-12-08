import { json } from '@/lib/server-utils';
import { allowBurst } from '@/lib/throttle';
import { SourceProviderError, lookupDoi } from '@/lib/sources/providers';

export const runtime = 'nodejs';
export const maxDuration = 20;

/** GET /api/sources/doi?doi=10.xxxx/yyy — one work from Crossref, with open-access status from OpenAlex. */
export async function GET(req: Request) {
  const raw = (new URL(req.url).searchParams.get('doi') || '').slice(0, 300);
  if (!raw.trim()) return json({ error: 'Paste a DOI, like 10.1038/nature12373.' }, 400);
  if (!allowBurst(req, 'doi')) return json({ error: 'Too many lookups in a few minutes. Wait a moment and try again.' }, 429);
  try {
    return json(await lookupDoi(raw));
  } catch (e) {
    if (e instanceof SourceProviderError) return json({ error: e.message, kind: e.kind }, e.kind === 'not_found' ? 404 : e.kind === 'bad_request' ? 400 : e.kind === 'rate_limited' ? 429 : 502);
    console.error('doi lookup failed', e instanceof Error ? e.message : 'unknown');
    return json({ error: 'The DOI services are not responding. Try again in a minute.' }, 502);
  }
}
