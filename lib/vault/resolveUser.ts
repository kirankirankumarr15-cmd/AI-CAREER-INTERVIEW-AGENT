import 'server-only';
import { createClient as createAdminClient } from '@supabase/supabase-js';
import { createClient } from '@/utils/supabase/server';
import { getAuthenticatedUser } from '@/lib/auth/serverAuth';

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

export async function resolveVaultUser() {
  const supabase = await createClient();
  const authUser = await getAuthenticatedUser();
  const {
    data: { user: sbUser },
  } = await supabase.auth.getUser();
  const user = sbUser || (authUser ? { id: authUser.id, email: authUser.email } : null);
  const admin = getStorageClient(supabase);
  const db = !sbUser ? admin : supabase;
  return { supabase: db, storage: admin, user, hasSupabaseAuth: Boolean(sbUser) };
}
