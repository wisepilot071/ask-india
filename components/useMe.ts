'use client';
import { useEffect, useState } from 'react';
import type { Limits, PaidPlan, Period, Plan } from '@/lib/shared';

export type Me = {
  viewer: { email: string | null; plan: Plan; planUntil: string | null; isStudent: boolean; signedIn: boolean };
  limits: Limits;
  allLimits: Record<Plan, Limits>;
  prices: Record<PaidPlan, Record<Period, number>>;
  features: { accounts: boolean; liveData: boolean; ai: boolean; email: boolean; payments: boolean };
  cacheDays: number;
  support: string | null;
  promo: { text: string; ends: string } | null;
};

let cache: Promise<Me | null> | null = null;
export function loadMe(force = false) {
  if (!cache || force) cache = fetch('/api/me', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  return cache;
}

export function useMe() {
  const [me, setMe] = useState<Me | null>(null);
  useEffect(() => { let on = true; loadMe().then((m) => on && setMe(m)); return () => { on = false; }; }, []);
  return me;
}

/** Sends a signed-out visitor to sign in, then back here. Returns true when redirected. */
export async function requireSignIn() {
  const m = await loadMe();
  if (m?.viewer.signedIn) return false;
  window.location.href = '/login?next=' + encodeURIComponent(location.pathname + location.search);
  return true;
}
