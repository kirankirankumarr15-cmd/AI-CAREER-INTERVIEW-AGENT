import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createClient } from '@/utils/supabase/server';
import { getAuthenticatedUser } from '@/lib/auth/serverAuth';

export const dynamic = 'force-dynamic';

const STAFF_ROLES = new Set(['faculty', 'tpo', 'admin', 'hod', 'institution_admin']);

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
    return { error: NextResponse.json({ error: 'Forbidden: Faculty access required' }, { status: 403 }) };
  }

  return { supabase, user, role: effectiveRole };
}

export async function GET() {
  try {
    const auth = await requireFaculty();
    if ('error' in auth) return auth.error;
    const { supabase, user } = auth;

    // Fetch assigned students for this faculty member
    const { data: assignments } = await supabase
      .from('faculty_students')
      .select('student_id, department, batch')
      .eq('faculty_id', user.id);

    const studentIds = (assignments || []).map((a: any) => a.student_id);
    if (studentIds.length === 0) {
      return NextResponse.json({ students: [], summary: { onlineNow: 0, practicingNow: 0, activeToday: 0, avgScoreWeek: 0, inactive7Days: 0 } });
    }

    const [profilesRes, presenceRes, eventsRes] = await Promise.all([
      supabase.from('profiles').select('id, full_name, usn, department, batch, readiness_score').in('id', studentIds),
      supabase.from('student_presence').select('*').in('user_id', studentIds),
      supabase.from('student_activity_events').select('*').in('user_id', studentIds).order('created_at', { ascending: false }).limit(300),
    ]);

    const presenceMap = new Map((presenceRes.data || []).map((p: any) => [p.user_id, p]));
    const now = Date.now();

    const students = (profilesRes.data || []).map((p: any) => {
      const pres: any = presenceMap.get(p.id);
      const lastSeenMs = pres?.last_seen_at ? new Date(pres.last_seen_at).getTime() : 0;
      const isOffline = !lastSeenMs || now - lastSeenMs > 2 * 60 * 1000;
      const status = isOffline ? 'offline' : pres.status || 'online';
      const studentEvents = (eventsRes.data || []).filter((e: any) => e.user_id === p.id);
      const lastScored = studentEvents.find((e: any) => e.score != null);
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);
      const timeTodaySec = studentEvents
        .filter((e: any) => new Date(e.created_at).getTime() >= todayStart.getTime())
        .reduce((sum: number, e: any) => sum + (e.duration_seconds || 0), 0);

      return {
        id: p.id,
        fullName: p.full_name || 'Student',
        usn: p.usn || '—',
        department: p.department || '—',
        batch: p.batch || '—',
        status,
        currentModule: pres?.current_module || '—',
        lastSeenAt: pres?.last_seen_at || null,
        timeTodayMinutes: Math.round(timeTodaySec / 60),
        lastScore: lastScored?.score ?? null,
        readinessScore: p.readiness_score ?? 0,
        recentEvents: studentEvents.slice(0, 10),
      };
    });

    const onlineNow = students.filter((s) => s.status === 'online').length;
    const practicingNow = students.filter((s) => s.status === 'online' && s.currentModule !== 'Dashboard').length;
    const activeToday = students.filter((s) => s.timeTodayMinutes > 0 || s.status === 'online').length;
    const scored = students.filter((s) => s.lastScore != null);
    const avgScoreWeek = scored.length > 0 ? Math.round(scored.reduce((a, b) => a + Number(b.lastScore), 0) / scored.length) : 0;
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
    const inactive7Days = students.filter((s) => !s.lastSeenAt || now - new Date(s.lastSeenAt).getTime() > sevenDaysMs).length;

    return NextResponse.json({
      students,
      summary: { onlineNow, practicingNow, activeToday, avgScoreWeek, inactive7Days },
    });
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
