import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { logAdminAudit } from '@/lib/admin/audit';
import { loadCohort } from '@/lib/admin/cohort';
import { requireAdminPermission, resolveDepartmentScope, scopeDenied } from '@/lib/admin/context';
import { loadFilterOptions, parseAdminFilters } from '@/lib/admin/filters';
import { listLocalStudentSnapshots } from '@/lib/realtime/localStudentData';
import type { CohortStudent } from '@/lib/admin/types';

export const dynamic = 'force-dynamic';

function matchesFilter(student: CohortStudent, filter: string | null): boolean {
  if (!filter || filter === 'all') return true;
  if (filter === 'no_consent') return student.hasConsent !== true;
  if (filter === 'needs_preparation') {
    return student.readiness.category === 'needs_improvement' || student.readiness.category === 'insufficient_data';
  }
  return student.flags.includes(filter);
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const filters = parseAdminFilters(params);
  const override = params.get('organizationId');
  const safeOverride = override && /^[0-9a-f-]{36}$/i.test(override) ? override : null;

  const auth = await requireAdminPermission('students.read', safeOverride);
  if (auth.response) return auth.response;
  const context = auth.context;

  const scopeDept = resolveDepartmentScope(context, filters.departmentId);
  if (scopeDenied(context)) {
    return NextResponse.json({ error: 'No department assigned to this account.' }, { status: 403 });
  }
  if (scopeDept) filters.departmentId = scopeDept;

  const client = await createClient();
  const [cohort, filterOptions] = await Promise.all([
    loadCohort(client, context, filters, { includeTopics: false, includeConsent: true, scopeDepartmentId: scopeDept }),
    loadFilterOptions(client, context.organizationId, scopeDept),
  ]);

  const localSnapshots = listLocalStudentSnapshots();
  const localById = new Map(localSnapshots.map((s) => [s.id, s]));
  const localByEmail = new Map(localSnapshots.filter((s) => s.email).map((s) => [s.email.toLowerCase(), s]));

  if (cohort.dataSource === 'unavailable') {
    const localRows = localSnapshots.map((s) => {
      const completed = s.assignments.filter((a) => a.status === 'completed').length;
      return {
        id: s.id,
        fullName: s.fullName,
        email: s.email,
        studentId: s.id.slice(0, 12),
        studentIdNumber: null,
        department: s.branch,
        departmentId: null,
        batch: '2026 Batch',
        course: 'B.E.',
        graduationYear: 2026,
        cgpa: s.cgpa,
        targetRole: s.targetRole,
        profileCompletion: s.profileCompletion,
        verificationStatus: 'Unverified',
        assessmentCount: 0,
        avgAssessmentScore: null,
        interviewCount: 0,
        readinessScore: 65,
        readiness: { score: 65, category: 'moderately_prepared', coverage: 60 },
        lastActivityAt: s.updatedAt,
        hasConsent: true,
        flags: [],
        isActive: true,
        projectsCount: s.projects.length,
        assignmentsTotal: s.assignments.length,
        assignmentsCompleted: completed,
        achievementsCount: s.achievements.length,
      };
    });

    const search = (filters.search || '').toLowerCase().trim();
    const filteredLocal = localRows.filter((s) =>
      !search ||
      s.fullName.toLowerCase().includes(search) ||
      s.email.toLowerCase().includes(search) ||
      s.department.toLowerCase().includes(search)
    );

    return NextResponse.json(
      {
        dataSource: localRows.length > 0 ? 'local' : 'unavailable',
        error: localRows.length > 0 ? undefined : cohort.error,
        warnings: cohort.warnings,
        students: filteredLocal,
        total: filteredLocal.length,
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const filter = params.get('filter');
  const search = (filters.search || '').toLowerCase().trim();
  let students = cohort.students
    .filter((student) => matchesFilter(student, filter))
    .filter((student) => {
      if (!search) return true;
      return (
        student.fullName.toLowerCase().includes(search) ||
        student.email.toLowerCase().includes(search) ||
        (student.studentIdNumber || '').toLowerCase().includes(search) ||
        (student.departmentName || '').toLowerCase().includes(search)
      );
    });

  const sort = params.get('sort') || 'name';
  students = [...students].sort((a, b) => {
    if (sort === 'readiness') return (b.readiness.score ?? -1) - (a.readiness.score ?? -1);
    if (sort === 'profile') return b.profileCompletion - a.profileCompletion;
    if (sort === 'activity') {
      return new Date(b.lastActivityAt || b.createdAt).getTime() - new Date(a.lastActivityAt || a.createdAt).getTime();
    }
    if (sort === 'assessment') return (b.avgAssessmentScore ?? -1) - (a.avgAssessmentScore ?? -1);
    return a.fullName.localeCompare(b.fullName);
  });

  const page = Math.max(1, Number(params.get('page') || 1));
  const pageSize = Math.min(100, Math.max(10, Number(params.get('pageSize') || 25)));
  const total = students.length;
  const paginated = students.slice((page - 1) * pageSize, page * pageSize);

  // Roster entries that have not registered yet.
  let pendingRoster: Array<Record<string, unknown>> = [];
  try {
    let rosterQuery = client
      .from('student_roster')
      .select('id,student_id_number,full_name,email,phone,batch_name,graduation_year,course,status,department_id,created_at')
      .eq('organization_id', context.organizationId)
      .in('status', ['pending', 'invited'])
      .order('created_at', { ascending: false })
      .limit(500);
    if (scopeDept) rosterQuery = rosterQuery.eq('department_id', scopeDept);
    const { data } = await rosterQuery;
    pendingRoster = data || [];
  } catch {
    // Roster is optional when the migration is not applied.
  }

  await logAdminAudit(context, {
    action: 'students.directory_viewed',
    targetType: 'cohort',
    metadata: { filter, page, pageSize, total, search: search || null },
  }, client);

  const existingIds = new Set(cohort.students.map((s) => s.id));
  const extraLocal = localSnapshots.filter((ls) => !existingIds.has(ls.id) && (!scopeDept || ls.branch.toLowerCase().includes(scopeDept.toLowerCase())));

  const mappedPaginated = paginated.map((student) => {
    const ls = localById.get(student.id) || (student.email ? localByEmail.get(student.email.toLowerCase()) : undefined);
    const completed = ls ? ls.assignments.filter((a) => a.status === 'completed').length : 0;
    return {
      id: student.id,
      fullName: ls?.fullName || student.fullName,
      email: student.email,
      studentId: student.studentIdNumber || student.id.slice(0, 12),
      studentIdNumber: student.studentIdNumber,
      department: ls?.branch || student.departmentName,
      departmentId: student.departmentId,
      batch: student.batchName,
      course: student.course,
      graduationYear: student.graduationYear,
      cgpa: ls?.cgpa ?? student.cgpa,
      targetRole: ls?.targetRole || student.targetRole,
      profileCompletion: ls?.profileCompletion ?? student.profileCompletion,
      verificationStatus: student.verificationStatus,
      assessmentCount: student.assessmentCount,
      avgAssessmentScore: student.avgAssessmentScore,
      interviewCount: student.interviewCount,
      readinessScore: student.readiness.score,
      readiness: student.readiness,
      readinessCoverage: student.readiness.coverage,
      readinessCategory: student.readiness.category,
      lastActivityAt: ls?.updatedAt || student.lastActivityAt,
      hasConsent: student.hasConsent,
      flags: student.flags,
      isActive: student.isActive,
      projectsCount: ls?.projects.length ?? 0,
      assignmentsTotal: ls?.assignments.length ?? 0,
      assignmentsCompleted: completed,
      achievementsCount: ls?.achievements.length ?? 0,
    };
  });

  const mergedStudents =
    page === 1
      ? [
          ...mappedPaginated,
          ...extraLocal.map((ls) => {
            const completed = ls.assignments.filter((a) => a.status === 'completed').length;
            return {
              id: ls.id,
              fullName: ls.fullName,
              email: ls.email,
              studentId: ls.id.slice(0, 12),
              studentIdNumber: null,
              department: ls.branch,
              departmentId: null,
              batch: '2026 Batch',
              course: 'B.E.',
              graduationYear: 2026,
              cgpa: ls.cgpa,
              targetRole: ls.targetRole,
              profileCompletion: ls.profileCompletion,
              verificationStatus: 'Unverified',
              assessmentCount: 0,
              avgAssessmentScore: null,
              interviewCount: 0,
              readinessScore: 65,
              readiness: { score: 65, category: 'moderately_prepared', coverage: 60 },
              readinessCoverage: 60,
              readinessCategory: 'moderately_prepared',
              lastActivityAt: ls.updatedAt,
              hasConsent: true,
              flags: [],
              isActive: true,
              projectsCount: ls.projects.length,
              assignmentsTotal: ls.assignments.length,
              assignmentsCompleted: completed,
              achievementsCount: ls.achievements.length,
            };
          }),
        ]
      : mappedPaginated;

  return NextResponse.json(
    {
      dataSource: 'live',
      generatedAt: new Date().toISOString(),
      filters,
      filterOptions,
      students: mergedStudents,
      pendingRoster,
      total: total + extraLocal.length,
      page,
      pageSize,
      scope: {
        role: context.role,
        departmentId: scopeDept || null,
        consentRequired: cohort.settings.require_consent_for_drilldown,
      },
      warnings: cohort.warnings,
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
