import { markPaid, verifyWebhookSignature } from '@/lib/razorpay';
import { json } from '@/lib/server-utils';

export const runtime = 'nodejs';

// Razorpay Dashboard > Webhooks: URL https://YOUR-DOMAIN/api/razorpay/webhook, event payment.captured.
export async function POST(req: Request) {
  const raw = await req.text();
  const sig = req.headers.get('x-razorpay-signature') || '';
  if (!verifyWebhookSignature(raw, sig)) return json({ error: 'bad signature' }, 400);
  try {
    const evt = JSON.parse(raw);
    if (evt.event === 'payment.captured' || evt.event === 'order.paid') {
      const pay = evt.payload?.payment?.entity;
      if (pay?.order_id) await markPaid(pay.order_id, pay.id);
    }
  } catch (e) {
    console.error('webhook error', e);
  }
  return json({ ok: true });
}
