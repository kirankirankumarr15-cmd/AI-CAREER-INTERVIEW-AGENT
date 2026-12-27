import { NextResponse } from 'next/server';
import { resolveVaultUser } from '@/lib/vault/resolveUser';
import { serializeError } from '@/lib/vault/errors';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const { supabase, user, mode } = await resolveVaultUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthenticated.' }, { status: 401 });
    }

    if (mode === 'local') {
      return NextResponse.json({ reports: [] });
    }

    const reports: Array<{
      id: string;
      title: string;
      category: string;
      score: number | null;
      created_at: string;
      href: string;
    }> = [];

    // 1. Interview Reports
    try {
      const { data: interviews } = await supabase
        .from('interview_sessions')
        .select('id, role, target_company, overall_score, created_at, status')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(20);

      for (const row of interviews || []) {
        reports.push({
          id: `interview-${row.id}`,
          title: `${row.role || 'Mock Interview'}${row.target_company ? ` — ${row.target_company}` : ''}`,
          category: 'Mock Interview Report',
          score: typeof row.overall_score === 'number' ? row.overall_score : null,
          created_at: row.created_at,
          href: '/interview/results',
        });
      }
    } catch {
      // table may vary across schemas
    }

    // 2. Saved Resume Versions
    try {
      const { data: resumes } = await supabase
        .from('resume_versions')
        .select('id, title, ats_score, created_at')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(20);

      for (const row of resumes || []) {
        reports.push({
          id: `resume-${row.id}`,
          title: row.title || 'Resume Analysis & ATS Report',
          category: 'ATS / Resume Report',
          score: typeof row.ats_score === 'number' ? row.ats_score : null,
          created_at: row.created_at,
          href: '/resume/ats',
        });
      }
    } catch {
      // optional table
    }

    // 3. Group Discussion Sessions
    try {
      const { data: gds } = await supabase
        .from('gd_sessions')
        .select('id, topic, overall_score, created_at')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(20);

      for (const row of gds || []) {
        reports.push({
          id: `gd-${row.id}`,
          title: row.topic || 'Group Discussion Report',
          category: 'Group Discussion Report',
          score: typeof row.overall_score === 'number' ? row.overall_score : null,
          created_at: row.created_at,
          href: `/interview/gd/report/${row.id}`,
        });
      }
    } catch {
      // optional table
    }

    reports.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
    return NextResponse.json({ reports });
  } catch (err) {
    const serialized = serializeError(err);
    console.error('[GET /api/documents/reports] Error:', serialized);
    return NextResponse.json(
      {
        error: 'Failed to load reports.',
        code: serialized.code || 'REPORTS_ERROR',
        ...(process.env.NODE_ENV !== 'production' ? { debug: serialized } : {}),
      },
      { status: 500 }
    );
  }
}
