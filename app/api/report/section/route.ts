import { json } from '@/lib/server-utils';
import { allowBurst } from '@/lib/throttle';
import { loadSection } from '@/lib/report/sections';
import { parseReportQuery } from '@/lib/report/query';
import { SECTION_KINDS, type SectionKind } from '@/lib/report/types';

export const runtime = 'nodejs';
export const maxDuration = 90;

/** GET /api/report/section?kind=google&q=&region=&lang= — one source of the Ask India report. */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const kind = u.searchParams.get('kind') as SectionKind;
  if (!SECTION_KINDS.includes(kind)) return json({ error: 'Unknown section.' }, 400);
  const q = parseReportQuery(u.searchParams);
  if (!q) return json({ error: 'Type a topic of at least 2 letters.' }, 400);
  // Six sections per report, so this allows about ten reports in five minutes from one address.
  if (!allowBurst(req, 'report', 60)) return json({ error: 'Too many reports in a few minutes. Wait a moment and try again.' }, 429);
  return json(await loadSection(kind, q, { fresh: u.searchParams.get('fresh') === '1' }));
}
