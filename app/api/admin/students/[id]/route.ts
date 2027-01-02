/**
 * /api/admin/students/[id]
 *
 * GET: Fetches real-time detailed student profile, projects, skills, certifications,
 * weekly assignments, preparation records, readiness metrics, and live session status.
 */

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { requireAdminPermission } from '@/lib/admin/context';
import { loadCohort } from '@/lib/admin/cohort';
import { getLocalStudentSnapshot } from '@/lib/realtime/localStudentData';
import { aggregateLiveUsers, listLocalUserSessions } from '@/lib/realtime/presenceServer';

export const dynamic = 'force-dynamic';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: studentId } = await context.params;
    const auth = await requireAdminPermission('students.read');
    if (auth.response) return auth.response;
    const adminCtx = auth.context;

    const localSnap = getLocalStudentSnapshot(studentId);
    const localSess = aggregateLiveUsers(listLocalUserSessions()).find((u) => u.userId === studentId);

    const supabase = await createClient();

    const sbQueryPromise = Promise.all([
      supabase
        .from('profiles')
        .select('id,full_name,email,phone,college,branch,department,batch_name,graduation_year,cgpa,target_role,skills,achievements,verification_status,readiness_score,profile_completion_percentage,created_at,updated_at')
        .eq('id', studentId)
        .maybeSingle(),
      supabase.from('skills').select('*').eq('user_id', studentId),
      supabase.from('projects').select('*').eq('user_id', studentId).order('created_at', { ascending: false }),
      supabase.from('certifications').select('*').eq('user_id', studentId).order('created_at', { ascending: false }),
      supabase.from('education').select('*').eq('user_id', studentId),
      supabase.from('weekly_assignments').select('*').eq('user_id', studentId).order('week_number', { ascending: true }),
      supabase.from('assessment_attempts').select('id,percentage,status,created_at').eq('user_id', studentId).order('created_at', { ascending: false }),
      supabase.from('interview_sessions').select('id,overall_score,status,created_at').eq('user_id', studentId).order('created_at', { ascending: false }),
      supabase.from('user_sessions').select('status,last_seen_at,login_at,current_module').eq('user_id', studentId).order('last_seen_at', { ascending: false }).limit(3),
      loadCohort(supabase, adminCtx, { search: '' }),
    ]);

    const timeoutPromise = new Promise<null>((resolve) => setTimeout(() => resolve(null), 1500));
    const sbResults = await Promise.race([sbQueryPromise, timeoutPromise]).catch(() => null);

    const [
      profRes,
      skillsRes,
      projRes,
      certRes,
      eduRes,
      assignRes,
      attemptsRes,
      interviewsRes,
      sessionRes,
      cohort,
    ] = sbResults || [
      { data: null },
      { data: [] },
      { data: [] },
      { data: [] },
      { data: [] },
      { data: [] },
      { data: [] },
      { data: [] },
      { data: [] },
      { students: [] },
    ];

    const matchedCohort = (cohort?.students || []).find((s: any) => s.id === studentId);
    const profile = profRes?.data;

    if (!profile && !matchedCohort && !localSnap) {
      return NextResponse.json({ success: false, error: 'Student not found' }, { status: 404 });
    }

    const activeSess = (sessionRes.data || []).find(
      (s: any) =>
        s.status !== 'OFFLINE' &&
        s.last_seen_at &&
        Date.now() - new Date(s.last_seen_at).getTime() <= 2 * 60 * 1000
    );

    const sbAssignments = (assignRes.data || []).map((a: any) => ({
      id: a.id,
      weekNumber: a.week_number,
      title: a.title,
      description: a.description,
      category: a.category,
      status: a.status,
      completedAt: a.completed_at,
      updatedAt: a.updated_at,
    }));
    const assignments = sbAssignments.length > 0 ? sbAssignments : (localSnap?.assignments || []);

    const sbProjects = (projRes.data || []).map((p: any) => ({
      id: p.id,
      title: p.title,
      description: p.description,
      techStack: p.tech_stack || [],
      verificationStatus: p.verification_status || 'Unverified',
      githubUrl: p.github_url,
    }));
    const projects = sbProjects.length > 0 ? sbProjects : (localSnap?.projects || []);

    const completedAssignments = assignments.filter((a: any) => a.status === 'completed').length;
    const completedAssessments = (attemptsRes.data || []).filter((a: any) => String(a.status).toLowerCase() === 'completed');
    const completedInterviews = (interviewsRes.data || []).filter((i: any) => String(i.status).toLowerCase() === 'completed');

    const realReadiness =
      matchedCohort?.readiness?.score ??
      (typeof profile?.readiness_score === 'number' ? profile.readiness_score : 0);

    const resolvedSkills =
      (skillsRes.data || []).length > 0
        ? (skillsRes.data || []).map((s: any) => s.name)
        : (localSnap && localSnap.skills.length > 0)
          ? localSnap.skills
          : Array.isArray(profile?.skills)
            ? profile.skills
            : [];

    const resolvedAchievements =
      localSnap && localSnap.achievements.length > 0
        ? localSnap.achievements
        : Array.isArray(profile?.achievements)
          ? profile.achievements
          : [];

    return NextResponse.json(
      {
        success: true,
        student: {
          id: studentId,
          fullName: localSnap?.fullName || profile?.full_name || matchedCohort?.fullName || 'Student',
          email: localSnap?.email || profile?.email || matchedCohort?.email || '',
          phone: localSnap?.phone || profile?.phone || '—',
          department:
            localSnap?.branch ||
            matchedCohort?.departmentName ||
            profile?.department ||
            profile?.branch ||
            'General',
          batch: profile?.batch_name || matchedCohort?.batchName || '—',
          graduationYear: profile?.graduation_year || matchedCohort?.graduationYear || 2026,
          cgpa: localSnap?.cgpa ?? profile?.cgpa ?? matchedCohort?.cgpa ?? 0,
          targetRole: localSnap?.targetRole || profile?.target_role || matchedCohort?.targetRole || 'Software Engineer',
          skills: resolvedSkills,
          skillItems: skillsRes.data || [],
          projects,
          certifications: (certRes.data || []).map((c: any) => ({
            id: c.id,
            name: c.name,
            issuer: c.issuer,
            issueDate: c.issue_date,
          })),
          education: eduRes.data || [],
          achievements: resolvedAchievements,
          weeklyAssignments: assignments,
          assignmentProgress: {
            total: assignments.length,
            completed: completedAssignments,
          },
          readinessScore: realReadiness,
          profileCompletion:
            localSnap?.profileCompletion ??
            matchedCohort?.profileCompletion ??
            profile?.profile_completion_percentage ??
            0,
          assessmentAttempts: completedAssessments.length,
          interviewSessions: completedInterviews.length,
          hasConsent: matchedCohort?.hasConsent ?? true,
          liveStatus: activeSess || localSess?.status === 'ONLINE' ? 'ONLINE' : 'OFFLINE',
          currentModule: activeSess?.current_module || localSess?.currentModule || null,
          lastSeenAt: (sessionRes.data || [])[0]?.last_seen_at || localSess?.lastSeenAt || null,
        },
        fetchedAt: new Date().toISOString(),
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    return NextResponse.json(
      { error: 'Failed to fetch student details', details: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}
