import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { z } from 'zod';
import { createClient } from '@/utils/supabase/server';
import { getAuthenticatedUser } from '@/lib/auth/serverAuth';
import {
  normalizeCanonicalRole,
  upsertUserSession,
  type SessionPresenceStatus,
} from '@/lib/realtime/presenceServer';

export const dynamic = 'force-dynamic';

const HeartbeatSchema = z.object({
  sessionId: z.string().min(1).max(120).optional().default('default'),
  status: z.enum(['online', 'idle', 'offline', 'ONLINE', 'IDLE', 'OFFLINE']).default('online'),
  currentModule: z.string().min(1).max(100).default('Dashboard'),
});

const throttleMap = new Map<string, number>();

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user: sbUser } } = await supabase.auth.getUser();
    const authUser = await getAuthenticatedUser();
    const user = sbUser
      ? { id: sbUser.id, email: sbUser.email || '', fullName: String(sbUser.user_metadata?.full_name || '') }
      : authUser;

    if (!user) {
      return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 });
    }

    const parsed = HeartbeatSchema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid presence payload' }, { status: 400 });
    }

    const upperStatus = parsed.data.status.toUpperCase() as SessionPresenceStatus;
    const throttleKey = `${user.id}::${parsed.data.sessionId}`;
    const now = Date.now();
    // Never throttle explicit OFFLINE transitions so tab close/logout always writes immediately
    if (upperStatus !== 'OFFLINE' && now - (throttleMap.get(throttleKey) || 0) < 4000) {
      return NextResponse.json({ ok: true, throttled: true });
    }
    throttleMap.set(throttleKey, now);

    const cookieStore = await cookies();
    let rawRole = cookieStore.get('careerpilot_user_role')?.value || 'student';
    let fullName =
      user.fullName ||
      decodeURIComponent(cookieStore.get('careerpilot_user_name')?.value || '') ||
      user.email.split('@')[0] ||
      'User';

    if (sbUser) {
      try {
        const [memberRes, profileRes] = await Promise.all([
          supabase.from('organization_members').select('role, full_name').eq('user_id', sbUser.id).eq('is_active', true).maybeSingle(),
          supabase.from('profiles').select('full_name, role').eq('id', sbUser.id).maybeSingle(),
        ]);
        rawRole = memberRes.data?.role || profileRes.data?.role || rawRole;
        fullName = String(profileRes.data?.full_name || memberRes.data?.full_name || fullName).trim();
      } catch {}
    }

    const canonicalRole = normalizeCanonicalRole(rawRole);

    upsertUserSession({
      userId: user.id,
      sessionId: parsed.data.sessionId,
      fullName,
      email: user.email,
      role: canonicalRole,
      status: upperStatus,
      currentModule: parsed.data.currentModule,
    });

    if (sbUser) {
      const nowIso = new Date().toISOString();
      try {
        await supabase.from('user_sessions').upsert(
          {
            user_id: sbUser.id,
            session_id: parsed.data.sessionId,
            full_name: fullName,
            email: user.email,
            role: canonicalRole,
            status: upperStatus,
            current_module: parsed.data.currentModule,
            last_seen_at: nowIso,
            logout_at: upperStatus === 'OFFLINE' ? nowIso : null,
            updated_at: nowIso,
          },
          { onConflict: 'user_id,session_id' }
        );
        if (canonicalRole === 'STUDENT') {
          await supabase.from('student_presence').upsert({
            user_id: sbUser.id,
            status: parsed.data.status.toLowerCase(),
            current_module: parsed.data.currentModule,
            last_seen_at: nowIso,
            updated_at: nowIso,
          });
        }
      } catch {}
    }

    return NextResponse.json({ ok: true, status: upperStatus, role: canonicalRole });
  } catch (err) {
    console.error('[/api/presence/heartbeat] Error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
