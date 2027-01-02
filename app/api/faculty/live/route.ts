import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createClient } from '@/utils/supabase/server';
import { getAuthenticatedUser } from '@/lib/auth/serverAuth';
import { listLocalStudentSnapshots } from '@/lib/realtime/localStudentData';
import { aggregateLiveUsers, listLocalUserSessions } from '@/lib/realtime/presenceServer';

export const dynamic = 'force-dynamic';

const STAFF_ROLES = new Set(['faculty', 'tpo', 'dpo', 'admin', 'hod', 'institution_admin', 'department_coordinator', 'super_admin']);

async function requireFaculty() {
  const supabase = await createClient();
  const authUser = await getAuthenticatedUser();
  const { data: { user: sbUser } } = await supabase.auth.getUser();
  const user = sbUser || (authUser ? { id: authUser.id, email: authUser.email } : null);

  if (!user) {
    return { error: NextResponse.json({ error: 'Unauthenticated' }, { status: 401 }) };
  }

  const cookieStore = await cookies();
  const cookieRole = (cookieStore.get('careerpilot_user_role')?.value || '').toLowerCase();
  let dbRole = '';
  try {
    const { data: prof } = await supabase
      .from('profiles')
      .select('role, department')
      .eq('id', user.id)
      .maybeSingle();
    dbRole = (prof?.role || '').toLowerCase();
  } catch {}

  const effectiveRole = dbRole || cookieRole;
  if (!STAFF_ROLES.has(effectiveRole)) {
    return { error: NextResponse.json({ error: 'Forbidden: Faculty/Staff access required' }, { status: 403 }) };
  }

  return { supabase, user, role: effectiveRole };
}

export async function GET() {
  try {
    const auth = await requireFaculty();
    if ('error' in auth) return auth.error;
    const { supabase, user } = auth;

    // 1. Assigned students for this faculty member, or department/cohort students for staff
    const { data: assignments } = await supabase
      .from('faculty_students')
      .select('student_id, department, batch')
      .eq('faculty_id', user.id);

    let studentIds = (assignments || []).map((a: any) => a.student_id);
    if (studentIds.length === 0) {
      // Fallback: load department/organization students when no explicit mapping rows exist yet
      const { data: fallbackStudents } = await supabase
        .from('profiles')
        .select('id')
        .eq('role', 'student')
        .limit(50);
      studentIds = (fallbackStudents || []).map((s: any) => s.id);
    }

    const localSnapshots = listLocalStudentSnapshots();
    const localSessions = aggregateLiveUsers(listLocalUserSessions());
    const localSessionByUserId = new Map(localSessions.map((u) => [u.userId, u]));
    const localById = new Map(localSnapshots.map((s) => [s.id, s]));

    if (studentIds.length === 0 && localSnapshots.length === 0) {
      return NextResponse.json({
        students: [],
        summary: { onlineNow: 0, practicingNow: 0, activeToday: 0, avgScoreWeek: 0, inactive7Days: 0 },
      });
    }

    const [profilesRes, presenceRes, userSessionsRes, eventsRes, projectsRes, weeklyRes] = await Promise.all([
      supabase.from('profiles').select('id, full_name, email, usn, department, branch, batch, cgpa, target_role, readiness_score').in('id', studentIds),
      supabase.from('student_presence').select('*').in('user_id', studentIds),
      supabase.from('user_sessions').select('user_id, status, current_module, last_seen_at, login_at').in('user_id', studentIds),
      supabase.from('student_activity_events').select('*').in('user_id', studentIds).order('created_at', { ascending: false }).limit(300),
      supabase.from('projects').select('id, user_id, title, verification_status').in('user_id', studentIds),
      supabase.from('weekly_assignments').select('id, user_id, title, status, week_number, updated_at').in('user_id', studentIds),
    ]);

    const presenceMap = new Map((presenceRes.data || []).map((p: any) => [p.user_id, p]));
    const sessionsByUser = new Map<string, any[]>();
    for (const row of (userSessionsRes.data || []) as any[]) {
      sessionsByUser.set(row.user_id, [...(sessionsByUser.get(row.user_id) || []), row]);
    }
    const projectsByUser = new Map<string, any[]>();
    for (const proj of (projectsRes.data || []) as any[]) {
      projectsByUser.set(proj.user_id, [...(projectsByUser.get(proj.user_id) || []), proj]);
    }
    const weeklyByUser = new Map<string, any[]>();
    for (const wa of (weeklyRes.data || []) as any[]) {
      weeklyByUser.set(wa.user_id, [...(weeklyByUser.get(wa.user_id) || []), wa]);
    }

    const now = Date.now();

    const students = (profilesRes.data || []).map((p: any) => {
      const pres: any = presenceMap.get(p.id);
      const userSess = sessionsByUser.get(p.id) || [];
      const activeSess = userSess.find(
        (s) => s.status !== 'OFFLINE' && s.last_seen_at && now - new Date(s.last_seen_at).getTime() <= 2 * 60 * 1000
      );
      const localSess = localSessionByUserId.get(p.id);
      const localSnap = localById.get(p.id);
      const lastSeenAt = activeSess?.last_seen_at || localSess?.lastSeenAt || pres?.last_seen_at || userSess[0]?.last_seen_at || null;
      const lastSeenMs = lastSeenAt ? new Date(lastSeenAt).getTime() : 0;
      const isOnline = Boolean(activeSess) || localSess?.status === 'ONLINE' || (lastSeenMs > 0 && now - lastSeenMs <= 2 * 60 * 1000 && pres?.status !== 'offline');
      const status = isOnline ? (pres?.status === 'idle' ? 'idle' : 'online') : 'offline';

      const studentEvents = (eventsRes.data || []).filter((e: any) => e.user_id === p.id);
      const lastScored = studentEvents.find((e: any) => e.score != null);
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);
      const timeTodaySec = studentEvents
        .filter((e: any) => new Date(e.created_at).getTime() >= todayStart.getTime())
        .reduce((sum: number, e: any) => sum + (e.duration_seconds || 0), 0);

      const userProjects = (projectsByUser.get(p.id) || []).length > 0 ? (projectsByUser.get(p.id) || []) : (localSnap?.projects || []);
      const userAssignments = (weeklyByUser.get(p.id) || []).length > 0 ? (weeklyByUser.get(p.id) || []) : (localSnap?.assignments || []);
      const completedAssignments = userAssignments.filter((a: any) => a.status === 'completed').length;

      return {
        id: p.id,
        fullName: localSnap?.fullName || p.full_name || 'Student',
        email: localSnap?.email || p.email || '',
        usn: p.usn || '—',
        department: localSnap?.branch || p.department || p.branch || '—',
        batch: p.batch || '—',
        cgpa: localSnap?.cgpa ?? p.cgpa ?? 0,
        targetRole: localSnap?.targetRole || p.target_role || '—',
        status,
        currentModule: activeSess?.current_module || localSess?.currentModule || pres?.current_module || '—',
        lastSeenAt,
        timeTodayMinutes: Math.round(timeTodaySec / 60),
        lastScore: lastScored?.score ?? null,
        readinessScore: p.readiness_score ?? 0,
        projectCount: userProjects.length,
        projects: userProjects.slice(0, 5),
        assignmentTotal: userAssignments.length,
        assignmentCompleted: completedAssignments,
        weeklyAssignments: userAssignments.slice(0, 6),
        recentEvents: studentEvents.slice(0, 10),
      };
    });

    // Append SQLite-only local students not already returned from Supabase
    const seenIds = new Set(students.map((s) => s.id));
    for (const ls of localSnapshots) {
      if (seenIds.has(ls.id)) continue;
      const localSess = localSessionByUserId.get(ls.id);
      const completedAssignments = ls.assignments.filter((a) => a.status === 'completed').length;
      students.push({
        id: ls.id,
        fullName: ls.fullName,
        email: ls.email,
        usn: ls.id.slice(0, 10),
        department: ls.branch,
        batch: '2026',
        cgpa: ls.cgpa,
        targetRole: ls.targetRole,
        status: localSess?.status === 'ONLINE' ? 'online' : 'offline',
        currentModule: localSess?.currentModule || '—',
        lastSeenAt: localSess?.lastSeenAt || ls.updatedAt,
        timeTodayMinutes: 0,
        lastScore: null,
        readinessScore: 65,
        projectCount: ls.projects.length,
        projects: ls.projects.slice(0, 5),
        assignmentTotal: ls.assignments.length,
        assignmentCompleted: completedAssignments,
        weeklyAssignments: ls.assignments.slice(0, 6),
        recentEvents: [],
      });
    }

    const onlineNow = students.filter((s) => s.status === 'online').length;
    const practicingNow = students.filter((s) => s.status === 'online' && s.currentModule !== 'Dashboard').length;
    const activeToday = students.filter((s) => s.timeTodayMinutes > 0 || s.status === 'online').length;
    const scored = students.filter((s) => s.lastScore != null);
    const avgScoreWeek = scored.length > 0 ? Math.round(scored.reduce((a, b) => a + Number(b.lastScore), 0) / scored.length) : 0;
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
    const inactive7Days = students.filter((s) => !s.lastSeenAt || now - new Date(s.lastSeenAt).getTime() > sevenDaysMs).length;

    return NextResponse.json(
      {
        students,
        summary: { onlineNow, practicingNow, activeToday, avgScoreWeek, inactive7Days },
        fetchedAt: new Date().toISOString(),
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('[/api/faculty/live] GET error:', err);
    return NextResponse.json({ error: 'Failed to load live faculty data' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireFaculty();
    if ('error' in auth) return auth.error;
    const { supabase, user } = auth;

    const body = await req.json();
    const studentId = body?.studentId;
    const message = typeof body?.message === 'string' ? body.message.trim().slice(0, 300) : '';
    if (!studentId || !message) {
      return NextResponse.json({ error: 'studentId and message are required' }, { status: 400 });
    }

    await supabase.from('faculty_nudges').insert({
      faculty_id: user.id,
      student_id: studentId,
      message,
    });

    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (err) {
    console.error('[/api/faculty/live] POST error:', err);
    return NextResponse.json({ error: 'Failed to send nudge' }, { status: 500 });
  }
}
