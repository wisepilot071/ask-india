import 'server-only';
import { cookies } from 'next/headers';
import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { createClient as createAdmin, type SupabaseClient } from '@supabase/supabase-js';
import { isPaid, type Plan } from '../shared';

export const hasSupabase = () => !!(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

/** Client acting as the signed-in user (row level security applies). */
export async function userClient(): Promise<SupabaseClient | null> {
  if (!hasSupabase()) return null;
  const store = await cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list: { name: string; value: string; options?: CookieOptions }[]) => {
        try { list.forEach(({ name, value, options }) => store.set(name, value, options)); } catch { /* called from a server component */ }
      },
    },
  });
}

/** Service-role client for server-only tables. Never send this to the browser. */
export function adminClient(): SupabaseClient | null {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) return null;
  return createAdmin(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
}

export type Viewer = { id: string | null; email: string | null; plan: Plan; planUntil: string | null; isStudent: boolean };

const ANON: Viewer = { id: null, email: null, plan: 'anon', planUntil: null, isStudent: false };

/** A stored plan counts while plan_until is in the future; plan_until null on a paid plan means lifetime. */
export function effectivePlan(plan: string | null | undefined, until: string | null | undefined): Plan {
  if (!plan || !isPaid(plan as Plan)) return 'free';
  if (until && new Date(until) <= new Date()) return 'free';
  return plan as Plan;
}

export async function getViewer(): Promise<Viewer> {
  const sb = await userClient();
  if (!sb) return ANON;
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return ANON;
  const { data: p } = await sb.from('profiles').select('plan, plan_until, is_student').eq('id', user.id).maybeSingle();
  return { id: user.id, email: user.email ?? null, plan: effectivePlan(p?.plan, p?.plan_until), planUntil: p?.plan_until ?? null, isStudent: !!p?.is_student };
}
