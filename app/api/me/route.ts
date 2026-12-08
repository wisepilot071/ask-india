import { getViewer, hasSupabase } from '@/lib/supabase/server';
import { hasDataForSEO } from '@/lib/dataforseo';
import { hasAnthropic } from '@/lib/ai';
import { hasEmail, json, limitsFor } from '@/lib/server-utils';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const viewer = await getViewer();
  return json({
    viewer: { email: viewer.email, plan: viewer.plan, isStudent: viewer.isStudent, signedIn: !!viewer.id },
    limits: limitsFor(viewer.plan),
    allLimits: { anon: limitsFor('anon'), account: limitsFor('free') },
    features: {
      accounts: hasSupabase(),
      liveData: hasDataForSEO(),
      ai: hasAnthropic(),
      email: hasEmail(),
      // Academic sources (OpenAlex, Crossref) need no key.
      sources: true,
    },
    cacheDays: +(process.env.CACHE_DAYS || 30),
    support: process.env.SUPPORT_EMAIL || null,
  });
}
