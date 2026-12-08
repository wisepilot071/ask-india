import { getViewer } from '@/lib/supabase/server';
import { markPaid, verifyPaymentSignature } from '@/lib/razorpay';
import { json } from '@/lib/server-utils';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  const viewer = await getViewer();
  if (!viewer.id) return json({ error: 'Sign in first.' }, 401);
  let b: Record<string, string>;
  try { b = await req.json(); } catch { return json({ error: 'Send JSON.' }, 400); }
  const { razorpay_order_id: o, razorpay_payment_id: p, razorpay_signature: s } = b;
  if (!o || !p || !s || !verifyPaymentSignature(o, p, s)) return json({ error: 'Payment could not be verified.' }, 400);
  try {
    const uid = await markPaid(o, p);
    if (uid !== viewer.id) return json({ error: 'This payment belongs to another account.' }, 403);
    return json({ ok: true });
  } catch (e) {
    console.error('verify failed', e);
    return json({ error: 'Payment received but the upgrade failed. Contact support with your payment ID.' }, 500);
  }
}
