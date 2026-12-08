import { json } from '@/lib/server-utils';
import { allowBurst } from '@/lib/throttle';
import { SourceProviderError, searchOpenAlex } from '@/lib/sources/providers';
import { SOURCE_TYPES, type SourceSearchParams } from '@/lib/sources/types';

export const runtime = 'nodejs';
export const maxDuration = 20;

const year = (v: string | null) => {
  const n = v ? Number(v) : NaN;
  return Number.isInteger(n) && n >= 1800 && n <= 2100 ? n : null;
};

/** GET /api/sources/search?q=&from=&to=&oa=1&type=&page= — published works from OpenAlex. */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const q = (u.searchParams.get('q') || '').normalize('NFC').replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200);
  if (q.length < 2) return json({ error: 'Type a topic or question of at least 2 letters.' }, 400);
  const type = u.searchParams.get('type');
  const p: SourceSearchParams = {
    q,
    fromYear: year(u.searchParams.get('from')),
    toYear: year(u.searchParams.get('to')),
    openOnly: u.searchParams.get('oa') === '1',
    type: type && (SOURCE_TYPES as readonly string[]).includes(type) ? type : null,
    page: Math.min(20, Math.max(1, Number(u.searchParams.get('page')) || 1)),
  };
  if (!allowBurst(req, 'sources')) return json({ error: 'Too many source searches in a few minutes. Wait a moment and try again.' }, 429);
  try {
    return json(await searchOpenAlex(p));
  } catch (e) {
    if (e instanceof SourceProviderError) return json({ error: e.message, kind: e.kind, provider: e.provider }, e.kind === 'rate_limited' ? 429 : e.kind === 'bad_request' ? 400 : 502);
    console.error('sources search failed', e instanceof Error ? e.message : 'unknown');
    return json({ error: 'The source index is not responding. Try again in a minute.' }, 502);
  }
}
