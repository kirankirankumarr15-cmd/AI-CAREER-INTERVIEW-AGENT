import { NextResponse } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { requireAdminPermission } from '@/lib/admin/context';
import {
  aggregateLiveUsers,
  listLocalUserSessions,
  normalizeCanonicalRole,
  type SessionPresenceStatus,
  type UserSessionRecord,
} from '@/lib/realtime/presenceServer';

export const dynamic = 'force-dynamic';

export async function GET() {
  const auth = await requireAdminPermission('analytics.read');
  if (auth.response) return auth.response;

  const supabase = await createClient();
  const merged = new Map<string, UserSessionRecord>();

  // 1. Seed from local DB sessions
  for (const row of listLocalUserSessions()) {
    merged.set(`${row.userId}::${row.sessionId}`, row);
  }

  // 2. Overlay authoritative Supabase user_sessions + student_presence if present
  try {
    const { data: sbSessions, error } = await supabase
      .from('user_sessions')
      .select('user_id,session_id,full_name,email,role,status,current_module,login_at,last_seen_at,logout_at,updated_at')
      .order('updated_at', { ascending: false })
      .limit(500);

    if (!error && Array.isArray(sbSessions)) {
      for (const r of sbSessions as Array<Record<string, unknown>>) {
        const rec: UserSessionRecord = {
          userId: String(r.user_id),
          sessionId: String(r.session_id),
          fullName: String(r.full_name || 'User'),
          email: String(r.email || ''),
          role: normalizeCanonicalRole(String(r.role)),
          status: String(r.status || 'OFFLINE').toUpperCase() as SessionPresenceStatus,
          currentModule: String(r.current_module || 'Dashboard'),
          loginAt: String(r.login_at),
          lastSeenAt: String(r.last_seen_at),
          logoutAt: r.logout_at ? String(r.logout_at) : null,
          updatedAt: String(r.updated_at),
        };
        merged.set(`${rec.userId}::${rec.sessionId}`, rec);
      }
    }
  } catch {
    // Non-blocking if remote user_sessions migration hasn't been pushed yet
  }

  const users = aggregateLiveUsers(Array.from(merged.values()));

  // Respect department scoping for Faculty (only STUDENT/FACULTY visibility in department when faculty role)
  const visibleUsers =
    auth.context.role === 'faculty'
      ? users.filter((u) => u.role === 'STUDENT' || u.userId === auth.context.userId)
      : users;

  const counts = {
    total: visibleUsers.length,
    online: visibleUsers.filter((u) => u.status === 'ONLINE').length,
    studentOnline: visibleUsers.filter((u) => u.status === 'ONLINE' && u.role === 'STUDENT').length,
    facultyOnline: visibleUsers.filter((u) => u.status === 'ONLINE' && u.role === 'FACULTY').length,
    tpoOnline: visibleUsers.filter((u) => u.status === 'ONLINE' && u.role === 'TPO').length,
    adminOnline: visibleUsers.filter((u) => u.status === 'ONLINE' && u.role === 'ADMIN').length,
  };

  return NextResponse.json(
    {
      users: visibleUsers,
      counts,
      fetchedAt: new Date().toISOString(),
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
