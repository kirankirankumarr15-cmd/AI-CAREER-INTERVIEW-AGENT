import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createClient } from '@/utils/supabase/server';
import { nodeDb } from '@/lib/db/nodeDb';
import { normalizeCanonicalRole, upsertUserSession } from '@/lib/realtime/presenceServer';

export const dynamic = 'force-dynamic';

const STAFF_EMAILS = new Set(['hod@pesitm.edu.in', 'admin@pesitm.edu.in']);

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const sessionId =
      typeof body?.sessionId === 'string' && body.sessionId.trim().length > 0
        ? body.sessionId.trim().slice(0, 120)
        : `sess_${Date.now()}`;
    const currentModule =
      typeof body?.currentModule === 'string' && body.currentModule.trim().length > 0
        ? body.currentModule.trim().slice(0, 100)
        : 'Dashboard';

    const supabase = await createClient();
    const { data, error } = await supabase.auth.getUser();

    if (!error && data.user) {
      const email = (data.user.email || '').toLowerCase();

      const [memberRes, profileRes] = await Promise.all([
        supabase
          .from('organization_members')
          .select('role, full_name')
          .eq('user_id', data.user.id)
          .eq('is_active', true)
          .maybeSingle(),
        supabase
          .from('profiles')
          .select('full_name, role')
          .eq('id', data.user.id)
          .maybeSingle(),
      ]);

      const rawRole =
        memberRes.data?.role ||
        profileRes.data?.role ||
        (STAFF_EMAILS.has(email) ? 'tpo' : 'student');

      const actualName =
        String(
          profileRes.data?.full_name ||
            memberRes.data?.full_name ||
            data.user.user_metadata?.full_name ||
            email.split('@')[0] ||
            'User'
        ).trim();

      const canonicalRole = normalizeCanonicalRole(rawRole);

      nodeDb.syncUser({
        id: data.user.id,
        email,
        fullName: actualName,
        role: rawRole,
      });

      upsertUserSession({
        userId: data.user.id,
        sessionId,
        fullName: actualName,
        email,
        role: canonicalRole,
        status: 'ONLINE',
        currentModule,
        isLoginEvent: true,
      });

      const nowIso = new Date().toISOString();
      try {
        await supabase.from('user_sessions').upsert(
          {
            user_id: data.user.id,
            session_id: sessionId,
            full_name: actualName,
            email,
            role: canonicalRole,
            status: 'ONLINE',
            current_module: currentModule,
            login_at: nowIso,
            last_seen_at: nowIso,
            logout_at: null,
            updated_at: nowIso,
          },
          { onConflict: 'user_id,session_id' }
        );
        if (canonicalRole === 'STUDENT') {
          await supabase.from('student_presence').upsert({
            user_id: data.user.id,
            status: 'online',
            current_module: currentModule,
            last_seen_at: nowIso,
            updated_at: nowIso,
          });
        }
      } catch {
        // Non-blocking if migration not yet applied remotely
      }

      return NextResponse.json({
        success: true,
        userId: data.user.id,
        fullName: actualName,
        role: canonicalRole,
        sessionId,
      });
    }

    if (process.env.NODE_ENV === 'production') {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }

    const cookieStore = await cookies();
    const userIdCookie = cookieStore.get('careerpilot_user_id')?.value;
    const emailCookie = cookieStore.get('careerpilot_user_email')?.value;
    if (cookieStore.get('careerpilot_session')?.value !== 'active' || !userIdCookie || !emailCookie) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }

    const userId = decodeURIComponent(userIdCookie);
    const normalizedEmail = decodeURIComponent(emailCookie).toLowerCase();
    const fullName = decodeURIComponent(
      cookieStore.get('careerpilot_user_name')?.value || normalizedEmail.split('@')[0]
    );
    const cookieRole = cookieStore.get('careerpilot_user_role')?.value || (STAFF_EMAILS.has(normalizedEmail) ? 'tpo' : 'student');
    const canonicalRole = normalizeCanonicalRole(cookieRole);

    nodeDb.syncUser({
      id: userId,
      email: normalizedEmail,
      fullName,
      role: cookieRole,
    });

    upsertUserSession({
      userId,
      sessionId,
      fullName,
      email: normalizedEmail,
      role: canonicalRole,
      status: 'ONLINE',
      currentModule,
      isLoginEvent: true,
    });

    return NextResponse.json({
      success: true,
      userId,
      fullName,
      role: canonicalRole,
      sessionId,
    });
  } catch (error) {
    console.error('[auth/track-login] Failed to record login:', error);
    return NextResponse.json({ error: 'Unable to record login activity.' }, { status: 500 });
  }
}
