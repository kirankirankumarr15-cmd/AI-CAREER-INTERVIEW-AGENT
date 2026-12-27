import { NextResponse } from 'next/server';
import { resolveVaultUser } from '@/lib/vault/resolveUser';
import { getAuthenticatedUser } from '@/lib/auth/serverAuth';

export const dynamic = 'force-dynamic';

export async function GET() {
  const authUser = await getAuthenticatedUser();
  if (!authUser || !['admin', 'tpo', 'super_admin'].includes((authUser.role || '').toLowerCase())) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { supabase, storage, user } = await resolveVaultUser();
  const checks = {
    envConfigured: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)),
    serviceRoleConfigured: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY),
    sessionActive: Boolean(user?.id),
    tableAccessible: false,
    bucketAccessible: false,
    tableError: null as string | null,
    bucketError: null as string | null,
  };

  try {
    const { error } = await supabase.from('documents').select('id').limit(1);
    if (error) {
      checks.tableError = `${error.code || 'ERR'}: ${error.message}`;
    } else {
      checks.tableAccessible = true;
    }
  } catch (e: unknown) {
    checks.tableError = e instanceof Error ? e.message : 'Unknown table check error';
  }

  try {
    const { data, error } = await storage.storage.getBucket('documents');
    if (error || !data) {
      checks.bucketError = error?.message || 'Bucket "documents" not found';
    } else {
      checks.bucketAccessible = true;
    }
  } catch (e: unknown) {
    checks.bucketError = e instanceof Error ? e.message : 'Unknown bucket check error';
  }

  const healthy =
    checks.envConfigured &&
    checks.sessionActive &&
    checks.tableAccessible &&
    checks.bucketAccessible;

  return NextResponse.json({ healthy, checks }, { status: healthy ? 200 : 503 });
}
