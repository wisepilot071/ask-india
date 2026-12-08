import { getViewer, hasSupabase } from '@/lib/supabase/server';
import { hasDataForSEO } from '@/lib/dataforseo';
import { hasAnthropic } from '@/lib/ai';
import { hasRazorpay } from '@/lib/razorpay';
import { allPrices, hasEmail, json, limitsFor } from '@/lib/server-utils';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const viewer = await getViewer();
  return json({
    viewer: { email: viewer.email, plan: viewer.plan, planUntil: viewer.planUntil, isStudent: viewer.isStudent, signedIn: !!viewer.id },
    limits: limitsFor(viewer.plan),
    allLimits: { anon: limitsFor('anon'), free: limitsFor('free'), starter: limitsFor('starter'), growth: limitsFor('growth'), business: limitsFor('business') },
    prices: allPrices(),
    features: {
      accounts: hasSupabase(),
      liveData: hasDataForSEO(),
      ai: hasAnthropic(),
      email: hasEmail(),
      payments: hasRazorpay() && !!process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID,
    },
    cacheDays: +(process.env.CACHE_DAYS || 30),
    support: process.env.SUPPORT_EMAIL || null,
    promo: process.env.PROMO_TEXT && process.env.PROMO_ENDS && new Date(process.env.PROMO_ENDS) > new Date()
      ? { text: process.env.PROMO_TEXT, ends: process.env.PROMO_ENDS } : null,
  });
}
