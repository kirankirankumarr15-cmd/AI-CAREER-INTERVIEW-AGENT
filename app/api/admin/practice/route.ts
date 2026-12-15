import { NextResponse } from 'next/server';
import { nodeDb } from '@/lib/db/nodeDb';
import { createClient } from '@/utils/supabase/server';
import { requireAdminPermission, resolveDepartmentScope, scopeDenied } from '@/lib/admin/context';
import { loadCohort } from '@/lib/admin/cohort';
import { parseAdminFilters } from '@/lib/admin/filters';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await requireAdminPermission('analytics.read');
  if (auth.response) return auth.response;
  const context = auth.context;

  try {
    if (context.isDevFallback) {
      const cohortSummary = nodeDb.getCohortSummary();
      const students = nodeDb.getAllStudentsProgress();
      return NextResponse.json(
        {
          dataSource: 'local',
          summary: {
            totalStudents: cohortSummary.totalRegisteredStudents,
            activeStudents: cohortSummary.activePracticingStudents,
            solvedProblems: cohortSummary.cohortTotalSolved,
            attemptRecords: cohortSummary.totalAttemptRecords,
            averageSolvedPerActiveStudent: Number(cohortSummary.cohortAverageSolved),
          },
          students: students.map((student) => ({
            userId: student.userId,
            fullName: student.fullName,
            email: student.email,
            department: 'Local records',
            solvedProblems: student.totalSolved,
            attemptRecords: student.totalAttempted,
            accuracy: student.accuracy,
          })),
          warning: 'Local development metrics include accounts synchronized to this server.',
        }
      );
    }

    const filters = parseAdminFilters(new URL(request.url).searchParams);
    const departmentScope = resolveDepartmentScope(context, filters.departmentId);
    if (scopeDenied(context)) {
      return NextResponse.json(
        { error: 'No department assigned', message: 'Ask an institution administrator to assign your department.' },
        { status: 403 }
      );
    }

    const client = await createClient();
    const cohort = await loadCohort(client, context, filters, { scopeDepartmentId: departmentScope });
    if (cohort.dataSource === 'unavailable') {
      return NextResponse.json({ error: cohort.error || 'Unable to load authorized student records.' }, { status: 503 });
    }

    const studentStats = new Map<string, { solvedProblems: number; attemptRecords: number }>();
    let rows: Array<{ user_id: string; is_correct: boolean }> = [];
    const studentIds = cohort.students.map((student) => student.id);
    for (let start = 0; start < studentIds.length; start += 250) {
      const chunk = studentIds.slice(start, start + 250);
      let offset = 0;
      while (true) {
        const { data, error } = await client
          .from('practice_attempts')
          .select('user_id,is_correct')
          .in('user_id', chunk)
          .range(offset, offset + 999);
        if (error) {
          return NextResponse.json(
            { error: `Unable to load practice records: ${error.message}` },
            { status: 503 }
          );
        }
        const page = (data || []) as Array<{ user_id: string; is_correct: boolean }>;
        rows = rows.concat(page);
        if (page.length < 1000) break;
        offset += 1000;
      }
    }

    for (const row of rows) {
      const stats = studentStats.get(row.user_id) || { solvedProblems: 0, attemptRecords: 0 };
      stats.attemptRecords += 1;
      if (row.is_correct) stats.solvedProblems += 1;
      studentStats.set(row.user_id, stats);
    }

    const students = cohort.students.map((student) => {
      const stats = studentStats.get(student.id) || { solvedProblems: 0, attemptRecords: 0 };
      return {
        userId: student.id,
        fullName: student.fullName,
        email: student.email,
        department: student.departmentName,
        ...stats,
        accuracy: stats.attemptRecords
          ? Math.round((stats.solvedProblems / stats.attemptRecords) * 100)
          : 0,
      };
    });
    const activeStudents = students.filter((student) => student.attemptRecords > 0).length;
    const solvedProblems = rows.filter((row) => row.is_correct).length;
    const attemptRecords = rows.length;

    return NextResponse.json({
      dataSource: 'supabase',
      summary: {
        totalStudents: cohort.totals.profilesInScope,
        activeStudents,
        solvedProblems,
        attemptRecords,
        averageSolvedPerActiveStudent: activeStudents
          ? Number((solvedProblems / activeStudents).toFixed(1))
          : 0,
      },
      students,
      warning: cohort.totals.truncated
        ? 'Student details are limited to the first 3,000 matching profiles.'
        : undefined,
    });
  } catch (error) {
    console.error('Error fetching admin practice analytics:', error);
    return NextResponse.json(
      { error: 'Failed to retrieve authorized practice metrics.' },
      { status: 500 }
    );
  }
}
