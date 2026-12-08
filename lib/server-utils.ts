import 'server-only';
import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { adminClient, type Viewer } from './supabase/server';
import { LIMITS, PRICES, type Limits, type PaidPlan, type Period, type Plan } from './shared';

export const json = (body: unknown, status = 200) => NextResponse.json(body, { status });

export function sha(s: string) { return crypto.createHash('sha256').update(s).digest('hex'); }

export function clientIp(req: Request) {
  return (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || req.headers.get('x-real-ip') || 'unknown';
}

/** Plan limits; daily search limits can be overridden with LIMIT_ANON, LIMIT_FREE, LIMIT_STARTER, LIMIT_GROWTH, LIMIT_BUSINESS. */
export function limitsFor(plan: Plan): Limits {
  const base = LIMITS[plan];
  const env = process.env[`LIMIT_${plan.toUpperCase()}`];
  return env && +env > 0 ? { ...base, searchesDay: +env } : base;
}
export const limitFor = (plan: Plan) => limitsFor(plan).searchesDay;

export function priceFor(plan: PaidPlan, period: Period) {
  const env = process.env[`PRICE_${plan.toUpperCase()}_${period.toUpperCase()}`];
  return env && +env > 0 ? +env : PRICES[plan][period];
}
export function allPrices() {
  const out = {} as Record<PaidPlan, Record<Period, number>>;
  for (const p of Object.keys(PRICES) as PaidPlan[]) out[p] = { monthly: priceFor(p, 'monthly'), annual: priceFor(p, 'annual'), lifetime: priceFor(p, 'lifetime') };
  return out;
}

export type Bucket = 'search' | 'insight' | 'site' | 'ai-source' | 'article';

function subjectFor(req: Request, viewer: Viewer, bucket: Bucket) {
  const who = viewer.id ? `u:${viewer.id}` : `ip:${sha(clientIp(req) + (process.env.SUPABASE_SERVICE_ROLE_KEY || '').slice(0, 12))}`;
  return `${bucket}:${who}`;
}

/**
 * Uses one unit of a daily allowance. Returns remaining count, -1 when over the limit,
 * or null when no database is configured (local development: unlimited).
 */
export async function useQuota(req: Request, viewer: Viewer, bucket: 'search' | 'insight' | 'site', limitOverride?: number): Promise<number | null> {
  const admin = adminClient();
  if (!admin) return null;
  const l = limitsFor(viewer.plan);
  const limit = limitOverride ?? (bucket === 'insight' ? l.insightsDay : l.searchesDay);
  if (limit <= 0) return -1;
  const { data, error } = await admin.rpc('use_search', { p_subject: subjectFor(req, viewer, bucket), p_limit: limit });
  if (error) throw new Error('Usage check failed');
  const used = data as number;
  return used < 0 ? -1 : limit - used;
}

/** Same as useQuota for monthly allowances (AI-assistant questions, Content Studio articles). */
export async function useMonthly(req: Request, viewer: Viewer, bucket: 'ai-source' | 'article'): Promise<number | null> {
  const admin = adminClient();
  if (!admin) return null;
  const l = limitsFor(viewer.plan);
  const limit = bucket === 'article' ? l.articlesMonth : l.aiSourceMonth;
  if (limit <= 0) return -1;
  const { data, error } = await admin.rpc('use_monthly', { p_subject: subjectFor(req, viewer, bucket), p_limit: limit });
  if (error) throw new Error('Usage check failed');
  const used = data as number;
  return used < 0 ? -1 : limit - used;
}

export function cleanText(v: unknown, max: number) {
  return typeof v === 'string' ? v.slice(0, max) : '';
}

export const hasEmail = () => !!(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);

/** Sends one email through Resend. Returns false when email is not configured or sending failed. */
export async function sendEmail(to: string, subject: string, html: string) {
  if (!hasEmail()) return false;
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: process.env.EMAIL_FROM, to: [to], subject, html }),
      cache: 'no-store',
    });
    return r.ok;
  } catch { return false; }
}

export const siteUrl = () => (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, '');

export const escHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));

/** Vercel Cron sends "Authorization: Bearer $CRON_SECRET". */
export function cronAllowed(req: Request) {
  const s = process.env.CRON_SECRET;
  return !!s && req.headers.get('authorization') === `Bearer ${s}`;
}
