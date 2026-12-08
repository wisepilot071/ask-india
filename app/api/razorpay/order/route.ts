import { adminClient, getViewer } from '@/lib/supabase/server';
import { createOrder, hasRazorpay } from '@/lib/razorpay';
import { json, priceFor } from '@/lib/server-utils';
import { PAID_PLANS, PLAN_LABEL, type PaidPlan, type Period } from '@/lib/shared';

export const runtime = 'nodejs';

const PERIODS: Period[] = ['monthly', 'annual', 'lifetime'];

export async function POST(req: Request) {
  if (!hasRazorpay()) return json({ error: 'Payments are not set up yet.' }, 501);
  const viewer = await getViewer();
  if (!viewer.id) return json({ error: 'Sign in to upgrade.' }, 401);
  const admin = adminClient();
  if (!admin) return json({ error: 'Database not configured.' }, 501);
  let b: Record<string, unknown> = {};
  try { b = await req.json(); } catch { /* defaults below */ }
  const plan = String(b.plan || 'growth') as PaidPlan;
  const period = String(b.period || 'monthly') as Period;
  if (!PAID_PLANS.includes(plan) || !PERIODS.includes(period)) return json({ error: 'Unknown plan.' }, 400);
  const amount = Math.round(priceFor(plan, period) * 100);
  try {
    const order = await createOrder(amount, `kb_${viewer.id.slice(0, 8)}_${Date.now()}`);
    await admin.from('payments').insert({ user_id: viewer.id, order_id: order.id, amount_paise: amount, status: 'created', plan, period });
    return json({ orderId: order.id, amount, currency: 'INR', keyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID, email: viewer.email, description: `${PLAN_LABEL[plan]} · ${period}` });
  } catch (e) {
    console.error('order failed', e);
    return json({ error: 'Could not start the payment. Try again.' }, 502);
  }
}
