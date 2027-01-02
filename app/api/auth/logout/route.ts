import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createClient } from '@/utils/supabase/server';
import { getAuthenticatedUser } from '@/lib/auth/serverAuth';
import {
  markAllUserSessionsOffline,
  normalizeCanonicalRole,
  upsertUserSession,
} from '@/lib/realtime/presenceServer';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const sessionId =
      typeof body?.sessionId === 'string' && body.sessionId.trim()
        ? body.sessionId.trim().slice(0, 120)
        : undefined;

    const supabase = await createClient();
    const { data: { user: sbUser } } = await supabase.auth.getUser();
    const authUser = await getAuthenticatedUser();
    const user = sbUser
      ? { id: sbUser.id, email: sbUser.email || '', fullName: String(sbUser.user_metadata?.full_name || '') }
      : authUser;

    if (user) {
      const cookieStore = await cookies();
      const rawRole = cookieStore.get('careerpilot_user_role')?.value || 'student';
      const canonicalRole = normalizeCanonicalRole(rawRole);
      const nowIso = new Date().toISOString();

      if (sessionId) {
        upsertUserSession({
          userId: user.id,
          sessionId,
          fullName: user.fullName || user.email.split('@')[0] || 'User',
          email: user.email,
          role: canonicalRole,
          status: 'OFFLINE',
        });
      } else {
        markAllUserSessionsOffline(user.id);
      }

      if (sbUser) {
        try {
          if (sessionId) {
            await supabase
              .from('user_sessions')
              .update({ status: 'OFFLINE', logout_at: nowIso, updated_at: nowIso })
              .eq('user_id', sbUser.id)
              .eq('session_id', sessionId);
          } else {
            await supabase
              .from('user_sessions')
              .update({ status: 'OFFLINE', logout_at: nowIso, updated_at: nowIso })
              .eq('user_id', sbUser.id);
          }
          if (canonicalRole === 'STUDENT') {
            await supabase
              .from('student_presence')
              .update({ status: 'offline', updated_at: nowIso })
              .eq('user_id', sbUser.id);
          }
        } catch {}
      }
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: true });
  }
}
