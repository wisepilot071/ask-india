import 'server-only';
import { cookies } from 'next/headers';
import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { createClient as createAdmin, type SupabaseClient } from '@supabase/supabase-js';
import type { Plan } from '../shared';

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

/** Ask India has no paid plans: every signed-in account is an ordinary account. Stored plan columns are ignored. */
export function effectivePlan(): Plan { return 'free'; }

export async function getViewer(): Promise<Viewer> {
  const sb = await userClient();
  if (!sb) return ANON;
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return ANON;
  const { data: p } = await sb.from('profiles').select('is_student').eq('id', user.id).maybeSingle();
  return { id: user.id, email: user.email ?? null, plan: effectivePlan(), planUntil: null, isStudent: !!p?.is_student };
}
