import 'server-only';
import { cookies } from 'next/headers';
import { createClient as createAdminClient } from '@supabase/supabase-js';
import { createClient } from '@/utils/supabase/server';
import { z } from 'zod';

const UuidSchema = z.string().uuid();

export interface VaultUser {
  id: string;
  email: string;
}

export function getStorageClient(fallbackSupabase: Awaited<ReturnType<typeof createClient>>) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (url && serviceKey) {
    return createAdminClient(url, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
  }
  return fallbackSupabase;
}

export function isLocalVaultAllowed(): boolean {
  return process.env.NODE_ENV !== 'production' || process.env.DATABASE_ENGINE === 'sqlite';
}

/**
 * Resolves the logged-in user cleanly and fast:
 * 1) Checks cookies first so local/OTP sessions resolve in <1ms without waiting on Supabase network timeouts.
 * 2) When a real Supabase auth cookie (sb-*-auth-token) exists, verifies via supabase.auth.getUser().
 */
export async function resolveVaultUser(): Promise<{
  supabase: Awaited<ReturnType<typeof createClient>>;
  storage: ReturnType<typeof getStorageClient>;
  user: VaultUser | null;
  authError: unknown;
  hasSupabaseAuth: boolean;
  mode: 'supabase' | 'local' | 'none';
}> {
  const cookieStore = await cookies().catch(() => null);
  const allCookies = cookieStore?.getAll() || [];
  const hasSupabaseCookie = allCookies.some(
    (c) =>
      c.name.startsWith('sb-') &&
      c.name.includes('-auth-token') &&
      c.name !== 'sb-careerpilot-auth-token' &&
      Boolean(c.value && c.value.trim() !== '' && c.value !== 'demo')
  );

  const supabase = await createClient();

  if (hasSupabaseCookie) {
    let sbUser: { id: string; email?: string } | null = null;
    let sbError: unknown = null;
    try {
      const { data, error } = await Promise.race([
        supabase.auth.getUser(),
        new Promise<{ data: { user: null }; error: Error }>((resolve) =>
          setTimeout(() => resolve({ data: { user: null }, error: new Error('Supabase auth timeout') }), 1800)
        ),
      ]);
      sbUser = data?.user || null;
      sbError = error || null;
    } catch (err) {
      sbError = err;
    }

    if (!sbError && sbUser?.id && UuidSchema.safeParse(sbUser.id).success) {
      return {
        supabase,
        storage: getStorageClient(supabase),
        user: { id: sbUser.id, email: sbUser.email || '' },
        authError: null,
        hasSupabaseAuth: true,
        mode: 'supabase',
      };
    }
  }

  if (isLocalVaultAllowed() && cookieStore) {
    const sessionCookie = cookieStore.get('careerpilot_session')?.value;
    const userIdCookie = cookieStore.get('careerpilot_user_id')?.value;
    const userEmailCookie = cookieStore.get('careerpilot_user_email')?.value;

    if (sessionCookie === 'active' && userIdCookie && userIdCookie.trim() !== '') {
      return {
        supabase,
        storage: getStorageClient(supabase),
        user: {
          id: decodeURIComponent(userIdCookie.trim()),
          email: userEmailCookie ? decodeURIComponent(userEmailCookie) : '',
        },
        authError: null,
        hasSupabaseAuth: false,
        mode: 'local',
      };
    }
  }

  return {
    supabase,
    storage: getStorageClient(supabase),
    user: null,
    authError: null,
    hasSupabaseAuth: false,
    mode: 'none',
  };
}
