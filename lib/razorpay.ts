import 'server-only';
import crypto from 'node:crypto';
import { adminClient, effectivePlan } from './supabase/server';
import { PERIOD_DAYS, isPaid, type PaidPlan, type Period } from './shared';

export const hasRazorpay = () => !!(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);

export async function createOrder(amountPaise: number, receipt: string) {
  const auth = Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString('base64');
  const res = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ amount: amountPaise, currency: 'INR', receipt }),
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`Razorpay HTTP ${res.status}`);
  return (await res.json()) as { id: string; amount: number; currency: string };
}

function safeEqual(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

export function verifyPaymentSignature(orderId: string, paymentId: string, signature: string) {
  const expected = crypto.createHmac('sha256', process.env.RAZORPAY_KEY_SECRET || '').update(`${orderId}|${paymentId}`).digest('hex');
  return safeEqual(expected, signature);
}

export function verifyWebhookSignature(rawBody: string, signature: string) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) return false;
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  return safeEqual(expected, signature);
}

const RANK: Record<string, number> = { free: 0, starter: 1, growth: 2, business: 3 };

/**
 * Marks an order paid and applies its plan. Safe to call twice for the same order.
 * Same plan: time is added on top of what is left. Higher plan: starts now. Lifetime: no end date.
 */
export async function markPaid(orderId: string, paymentId: string) {
  const admin = adminClient();
  if (!admin) throw new Error('Database not configured');
  const { data: pay } = await admin.from('payments').select('user_id, status, plan, period').eq('order_id', orderId).maybeSingle();
  if (!pay) throw new Error('Unknown order');
  if (pay.status === 'paid') return pay.user_id as string;
  const { data: claimed } = await admin.from('payments').update({ status: 'paid', payment_id: paymentId })
    .eq('order_id', orderId).neq('status', 'paid').select('user_id');
  if (!claimed?.length) return pay.user_id as string; // another request already applied it
  const plan = (pay.plan || 'growth') as PaidPlan;
  const period = (pay.period || 'monthly') as Period;
  const { data: prof } = await admin.from('profiles').select('plan, plan_until').eq('id', pay.user_id).maybeSingle();
  const current = effectivePlan(prof?.plan, prof?.plan_until);
  const currentLifetime = isPaid(current) && !prof?.plan_until;
  let until: string | null;
  let newPlan: PaidPlan = plan;
  const days = PERIOD_DAYS[period];
  if (days === null) until = null;
  else if (currentLifetime && RANK[current] >= RANK[plan]) { newPlan = current as PaidPlan; until = null; }
  else {
    const left = current === plan && prof?.plan_until && new Date(prof.plan_until) > new Date() ? new Date(prof.plan_until) : new Date();
    until = new Date(left.getTime() + days * 864e5).toISOString();
  }
  await admin.from('profiles').update({ plan: newPlan, plan_until: until }).eq('id', pay.user_id);
  return pay.user_id as string;
}
