import { NextResponse } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { getAuthenticatedUser } from '@/lib/auth/serverAuth';
import { getSqliteDb } from '@/lib/db/nodeDb';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const supabase = await createClient();
    const { data: { user: sbUser } } = await supabase.auth.getUser();
    const authUser = sbUser
      ? { id: sbUser.id, email: sbUser.email || '', fullName: String(sbUser.user_metadata?.full_name || ''), role: 'student' }
      : await getAuthenticatedUser();

    if (!authUser) {
      return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 });
    }

    if (sbUser) {
      const [profRes, skillsRes, projRes, eduRes, expRes, certRes, assignRes] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', sbUser.id).maybeSingle(),
        supabase.from('skills').select('*').eq('user_id', sbUser.id),
        supabase.from('projects').select('*').eq('user_id', sbUser.id).order('created_at', { ascending: false }),
        supabase.from('education').select('*').eq('user_id', sbUser.id),
        supabase.from('experiences').select('*').eq('user_id', sbUser.id),
        supabase.from('certifications').select('*').eq('user_id', sbUser.id),
        supabase.from('weekly_assignments').select('*').eq('user_id', sbUser.id).order('week_number', { ascending: true }),
      ]);

      return NextResponse.json(
        {
          userId: sbUser.id,
          source: 'supabase',
          profile: profRes.data || { id: sbUser.id, email: sbUser.email, full_name: authUser.fullName },
          skills: skillsRes.data || [],
          projects: projRes.data || [],
          education: eduRes.data || [],
          experiences: expRes.data || [],
          certifications: certRes.data || [],
          assignments: assignRes.data || [],
          fetchedAt: new Date().toISOString(),
        },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const db = getSqliteDb();
    let localProfile: Record<string, unknown> | null = null;
    let localSkills: unknown[] = [];
    let localAchievements: unknown[] = [];
    let localProjects: unknown[] = [];
    let localAssignments: unknown[] = [];

    try {
      const row = db
        .prepare('SELECT * FROM local_student_profiles WHERE user_id = ?')
        .get(authUser.id) as Record<string, unknown> | undefined;
      if (row) {
        const parsedSkills = row.skills ? JSON.parse(String(row.skills)) : [];
        const parsedAch = row.achievements ? JSON.parse(String(row.achievements)) : [];
        localAchievements = Array.isArray(parsedAch) ? parsedAch : [];
        localSkills = Array.isArray(parsedSkills)
          ? parsedSkills.map((s: unknown, i: number) =>
              typeof s === 'string'
                ? { id: `sk-${i}`, name: s, category: 'Technical', proficiency: 'Intermediate', verification_status: 'Verified' }
                : s
            )
          : [];
        localProfile = {
          id: authUser.id,
          email: row.email || authUser.email,
          full_name: row.full_name || authUser.fullName,
          role: authUser.role || 'student',
          college: row.college || 'PESITM Shivamogga',
          branch: row.branch || 'Computer Science & Engineering',
          year: row.year ?? 4,
          cgpa: row.cgpa ?? 8.0,
          phone: row.phone || '',
          location: row.location || '',
          target_role: row.target_role || 'Software Developer',
          target_roles: row.target_roles ? JSON.parse(String(row.target_roles)) : [],
          target_companies: row.target_companies ? JSON.parse(String(row.target_companies)) : [],
          achievements: localAchievements,
          github_url: row.github_url || '',
          linkedin_url: row.linkedin_url || '',
          portfolio_url: row.portfolio_url || '',
          profile_completion_percentage: row.profile_completion_percentage ?? 75,
        };
      }
    } catch {}

    try {
      localProjects = db
        .prepare('SELECT * FROM local_student_projects WHERE user_id = ? ORDER BY created_at DESC')
        .all(authUser.id);
    } catch {}

    try {
      localAssignments = db
        .prepare('SELECT * FROM weekly_assignments WHERE user_id = ? ORDER BY week_number ASC, updated_at DESC')
        .all(authUser.id);
    } catch {}

    return NextResponse.json(
      {
        userId: authUser.id,
        source: 'local',
        profile: localProfile || {
          id: authUser.id,
          email: authUser.email,
          full_name: authUser.fullName,
          role: authUser.role,
        },
        skills: localSkills,
        projects: localProjects,
        education: [],
        experiences: [],
        certifications: [],
        assignments: localAssignments,
        fetchedAt: new Date().toISOString(),
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to sync student state' },
      { status: 500 }
    );
  }
}
