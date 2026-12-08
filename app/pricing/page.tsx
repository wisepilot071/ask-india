'use client';
import { useState } from 'react';
import Link from 'next/link';
import { loadMe, useMe } from '@/components/useMe';
import { LIMITS, PAID_PLANS, PLAN_LABEL, PRICES, type Limits, type PaidPlan, type Period, type Plan } from '@/lib/shared';

type RazorpayOptions = Record<string, unknown>;
declare global { interface Window { Razorpay?: new (o: RazorpayOptions) => { open: () => void } } }

function loadCheckout(): Promise<boolean> {
  return new Promise((res) => {
    if (window.Razorpay) return res(true);
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = () => res(true); s.onerror = () => res(false);
    document.body.appendChild(s);
  });
}

const BLURB: Record<PaidPlan, string> = {
  starter: 'For one student or founder researching topics and planning content.',
  growth: 'For project teams that research and publish every week.',
  business: 'For agencies, clubs and departments running many projects.',
};
const PERIOD_LABEL: Record<Period, string> = { monthly: 'Monthly', annual: 'Annual', lifetime: 'Lifetime' };
const n = (x: number) => x.toLocaleString('en-IN');

function features(l: Limits) {
  return [
    `${n(l.searchesDay)} new searches a day`,
    l.aiSourceMonth ? `${n(l.aiSourceMonth)} AI-assistant question searches a month` : null,
    l.insightsDay ? `${n(l.insightsDay)} AI insight briefs a day` : null,
    l.articlesMonth ? `${n(l.articlesMonth)} Content Studio drafts a month` : null,
    l.alerts ? `${l.alerts} weekly listening alert${l.alerts === 1 ? '' : 's'}` : null,
    l.projects ? `${n(l.projects)} saved projects in ${l.folders} folder${l.folders === 1 ? '' : 's'}` : null,
    l.compare ? 'Refresh and compare results over time' : null,
    l.seats > 1 ? `Team workspace for ${l.seats} people` : null,
  ].filter(Boolean) as string[];
}

export default function Pricing() {
  const me = useMe();
  const [period, setPeriod] = useState<Period>('annual');
  const [msg, setMsg] = useState(''); const [busy, setBusy] = useState<string | null>(null);
  const prices = me?.prices || PRICES;
  const lim = (p: Plan) => me?.allLimits?.[p] || LIMITS[p];
  const current = me?.viewer.plan;

  const buy = async (plan: PaidPlan) => {
    setMsg('');
    if (!me?.viewer.signedIn) { window.location.href = '/login?next=/pricing'; return; }
    setBusy(plan);
    try {
      const r = await fetch('/api/razorpay/order', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ plan, period }) });
      const o = await r.json();
      if (!r.ok) { setMsg(o.error || 'Could not start the payment.'); return; }
      if (!(await loadCheckout()) || !window.Razorpay) { setMsg('The payment window could not load. Check your connection.'); return; }
      new window.Razorpay({
        key: o.keyId, amount: o.amount, currency: o.currency, order_id: o.orderId,
        name: 'Khojbin', description: o.description, prefill: { email: o.email || '' }, theme: { color: '#25226e' },
        handler: async (resp: Record<string, string>) => {
          const v = await fetch('/api/razorpay/verify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(resp) });
          const j = await v.json();
          if (v.ok) { await loadMe(true); setMsg(`You are on ${PLAN_LABEL[plan]}. Enjoy!`); setTimeout(() => (window.location.href = '/'), 1400); }
          else setMsg(j.error || 'Payment could not be verified.');
        },
        modal: { ondismiss: () => setMsg('Payment cancelled. You were not charged.') },
      }).open();
    } catch { setMsg('Network problem. Try again.'); }
    finally { setBusy(null); }
  };

  return (
    <main className="band">
      <div className="wrap">
        <h1 className="ph">Plans for every kind of research</h1>
        <p className="note">Prices in rupees, including all features listed. Pay with UPI, cards or netbanking. Plans do not renew on their own: you pay again only if you choose to. Cached searches never count toward your limits, and limits reset at midnight IST.</p>
        {me?.promo && <p className="promo inline">{me.promo.text}</p>}
        <div className="seg" role="group" aria-label="Billing period" style={{ marginTop: 16 }}>
          {(['monthly', 'annual', 'lifetime'] as Period[]).map((p) => (
            <button key={p} type="button" aria-pressed={period === p} onClick={() => setPeriod(p)}>{PERIOD_LABEL[p]}{p === 'annual' ? ' · save ~35%' : ''}</button>
          ))}
        </div>
        <div className="plans p5">
          <div className="card"><h2>Guest</h2><p className="price">₹0</p><p className="note">No sign-in.</p><ul>{features(lim('anon')).map((f) => <li key={f}>{f}</li>)}<li>Wheel, data cards, table, CSV and image export</li></ul></div>
          <div className="card"><h2>Free</h2><p className="price">₹0</p><p className="note">Sign in with Google or email.</p><ul>{features(lim('free')).map((f) => <li key={f}>{f}</li>)}<li>Search history</li></ul>
            {!me?.viewer.signedIn && me?.features.accounts && <Link className="btn" href="/login?next=/pricing">Sign up free</Link>}
            {current === 'free' && <p className="note"><b>Your plan</b></p>}
          </div>
          {PAID_PLANS.map((p) => {
            const price = prices[p][period];
            const monthly = period === 'annual' ? Math.round(price / 12) : null;
            return (
              <div key={p} className={'card' + (p === 'growth' ? ' hl' : '')}>
                {p === 'growth' && <span className="ribbon">Most popular</span>}
                <h2>{PLAN_LABEL[p]}</h2>
                <p className="price">₹{n(price)}<span className="note"> {period === 'monthly' ? '/ month' : period === 'annual' ? '/ year' : 'once'}</span></p>
                <p className="note">{monthly ? `About ₹${n(monthly)} a month. ` : ''}{period === 'lifetime' ? 'Pay once, keep the plan.' : ''}</p>
                <p>{BLURB[p]}</p>
                <ul>{features(lim(p)).map((f) => <li key={f}>{f}</li>)}</ul>
                {current === p && <p className="note"><b>Your plan</b>{me?.viewer.planUntil ? ` until ${new Date(me.viewer.planUntil).toLocaleDateString('en-IN')}` : ' (lifetime)'}. Paying again for the same plan adds time.</p>}
                <button className="btn pri" type="button" onClick={() => buy(p)} disabled={!!busy || (me ? !me.features.payments : true)}>
                  {busy === p ? 'Opening…' : current === p ? 'Add time' : `Get ${PLAN_LABEL[p]}`}
                </button>
              </div>
            );
          })}
        </div>
        {me && !me.features.payments && <p className="note" style={{ marginTop: 12 }}>Payments switch on when the site owner adds Razorpay keys.</p>}
        {msg && <p role="status" style={{ marginTop: 14 }}>{msg}</p>}

        <h2 className="ph2">Compare every feature</h2>
        <div className="scroll">
          <table className="cmp">
            <thead><tr><th>Feature</th>{(['anon', 'free', ...PAID_PLANS] as Plan[]).map((p) => <th key={p} className="n">{PLAN_LABEL[p]}</th>)}</tr></thead>
            <tbody>
              {([
                ['New searches a day', (l: Limits) => n(l.searchesDay)],
                ['AI-assistant question searches a month', (l: Limits) => n(l.aiSourceMonth)],
                ['AI insight briefs a day', (l: Limits) => n(l.insightsDay)],
                ['Content Studio drafts a month', (l: Limits) => n(l.articlesMonth)],
                ['Weekly listening alerts', (l: Limits) => n(l.alerts)],
                ['Saved projects', (l: Limits) => n(l.projects)],
                ['Project folders', (l: Limits) => n(l.folders)],
                ['Team seats', (l: Limits) => (l.seats > 1 ? n(l.seats) : '–')],
                ['Refresh and compare over time', (l: Limits) => (l.compare ? '✓' : '–')],
                ['Search history', (l: Limits) => (l.history ? '✓' : '–')],
                ['NEW / GONE markers on refreshed data', () => '✓'],
                ['Hide branches and suggestions', () => '✓'],
                ['CSV and image export', () => '✓'],
                ['Website analysis', () => '✓'],
                ['Free research index', () => '✓'],
              ] as [string, (l: Limits) => string][]).map(([label, f]) => (
                <tr key={label}><td>{label}</td>{(['anon', 'free', ...PAID_PLANS] as Plan[]).map((p) => <td key={p} className="n">{f(lim(p))}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="note" style={{ marginTop: 14 }}>Need more seats, higher limits or a GST invoice for your college or company? {me?.support ? <a href={`mailto:${me.support}`}>Write to us</a> : 'Contact the site owner'}.</p>
      </div>
    </main>
  );
}
