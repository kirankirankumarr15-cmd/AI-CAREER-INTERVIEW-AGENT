import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/utils/supabase/server';
import { getAuthenticatedUser } from '@/lib/auth/serverAuth';
import { nodeDb, getSqliteDb } from '@/lib/db/nodeDb';

export const dynamic = 'force-dynamic';

const AchievementSchema = z.object({
  id: z.string(),
  title: z.string().min(1),
  issuer: z.string().optional(),
  date: z.string().optional(),
  description: z.string().optional(),
});

const ProfileUpdateSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters').optional().or(z.literal('')),
  college: z.string().trim().min(2).optional().or(z.literal('')),
  branch: z.string().trim().min(2, 'Branch is required').optional().or(z.literal('')),
  year: z.number().int().min(1).max(5).optional(),
  cgpa: z.number().min(0).max(10).optional(),
  phone: z.string().optional(),
  location: z.string().optional(),
  targetRole: z.string().trim().min(2).optional().or(z.literal('')),
  targetRoles: z.array(z.string()).optional(),
  targetCompanies: z.array(z.string()).optional(),
  skills: z.array(z.string()).optional(),
  achievements: z.array(AchievementSchema).optional(),
  githubUrl: z.string().optional(),
  linkedInUrl: z.string().optional(),
  portfolioUrl: z.string().optional(),
});

function calculateCompletion(data: {
  fullName?: string;
  email?: string;
  branch?: string;
  cgpa?: number;
  targetRole?: string;
  targetRoles?: string[];
  skills?: string[];
}): number {
  let score = 0;
  if (data.fullName && data.email) score += 20;
  if (data.branch) score += 20;
  if (data.cgpa && data.cgpa > 0) score += 10;
  if (data.targetRole || (data.targetRoles && data.targetRoles.length > 0)) score += 20;
  if (data.skills && data.skills.length >= 3) score += 20;
  else if (data.skills && data.skills.length > 0) score += 10;
  score += 10;
  return Math.min(100, Math.max(15, score));
}

function ensureLocalProfileTable() {
  const db = getSqliteDb();
  db.exec(`
    CREATE TABLE IF NOT EXISTS local_student_profiles (
      user_id TEXT PRIMARY KEY,
      email TEXT,
      full_name TEXT,
      college TEXT,
      branch TEXT,
      year INTEGER,
      cgpa REAL,
      phone TEXT,
      location TEXT,
      target_role TEXT,
      target_roles TEXT,
      target_companies TEXT,
      skills TEXT,
      achievements TEXT,
      github_url TEXT,
      linkedin_url TEXT,
      portfolio_url TEXT,
      profile_completion_percentage INTEGER DEFAULT 75,
      updated_at TEXT
    );
  `);
  return db;
}

export async function GET() {
  try {
    const authUser = await getAuthenticatedUser();
    if (!authUser) {
      return NextResponse.json(
        { error: 'Unauthorized', message: 'Authentication required.' },
        { status: 401 }
      );
    }

    const supabase = await createClient();
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', authUser.id)
      .maybeSingle();

    if (profileError && profileError.code !== 'PGRST116') {
      // Fallback to local SQLite profile below
    }

    let localProfile: Record<string, unknown> | null = null;
    try {
      const db = ensureLocalProfileTable();
      const row = db.prepare('SELECT * FROM local_student_profiles WHERE user_id = ?').get(authUser.id) as
        | Record<string, unknown>
        | undefined;
      if (row) {
        localProfile = {
          id: row.user_id,
          email: row.email || authUser.email,
          fullName: row.full_name || authUser.fullName,
          role: authUser.role || 'student',
          college: row.college || 'PESITM Shivamogga',
          branch: row.branch || 'Computer Science & Engineering',
          year: row.year ?? 4,
          cgpa: row.cgpa ?? 8.0,
          phone: row.phone || '',
          location: row.location || '',
          targetRole: row.target_role || 'Software Developer',
          targetRoles: row.target_roles ? JSON.parse(String(row.target_roles)) : [],
          targetCompanies: row.target_companies ? JSON.parse(String(row.target_companies)) : [],
          skills: row.skills ? JSON.parse(String(row.skills)) : [],
          achievements: row.achievements ? JSON.parse(String(row.achievements)) : [],
          githubUrl: row.github_url || '',
          linkedInUrl: row.linkedin_url || '',
          portfolioUrl: row.portfolio_url || '',
          profileCompletionPercentage: row.profile_completion_percentage ?? 75,
        };
      }
    } catch {}

    return NextResponse.json(
      {
        success: true,
        profile: profile || localProfile || {
          id: authUser.id,
          email: authUser.email,
          fullName: authUser.fullName || 'Student',
          role: authUser.role || 'student',
          college: 'PESITM Shivamogga',
          profileCompletionPercentage: 30,
        },
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Server error fetching profile';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const authUser = await getAuthenticatedUser();
    if (!authUser) {
      return NextResponse.json(
        { error: 'Unauthorized', message: 'Authentication required.' },
        { status: 401 }
      );
    }

    const body = await req.json();
    const validation = ProfileUpdateSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          error: 'Validation failed',
          issues: validation.error.format(),
        },
        { status: 400 }
      );
    }

    const validData = validation.data;
    const completion = calculateCompletion({ ...validData, email: authUser.email });
    const nowIso = new Date().toISOString();

    // 1. Always persist in SQLite institutional sync store
    try {
      nodeDb.syncUser({
        id: authUser.id,
        email: authUser.email,
        fullName: validData.fullName || authUser.fullName || 'Student',
        role: authUser.role || 'student',
        college: validData.college || 'PESITM Shivamogga',
      });
      const db = ensureLocalProfileTable();
      const existing = db.prepare('SELECT * FROM local_student_profiles WHERE user_id = ?').get(authUser.id) as
        | Record<string, unknown>
        | undefined;

      db.prepare(
        `INSERT INTO local_student_profiles (
           user_id, email, full_name, college, branch, year, cgpa, phone, location,
           target_role, target_roles, target_companies, skills, achievements,
           github_url, linkedin_url, portfolio_url, profile_completion_percentage, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(user_id) DO UPDATE SET
           email = COALESCE(?, email),
           full_name = COALESCE(?, full_name),
           college = COALESCE(?, college),
           branch = COALESCE(?, branch),
           year = COALESCE(?, year),
           cgpa = COALESCE(?, cgpa),
           phone = COALESCE(?, phone),
           location = COALESCE(?, location),
           target_role = COALESCE(?, target_role),
           target_roles = COALESCE(?, target_roles),
           target_companies = COALESCE(?, target_companies),
           skills = COALESCE(?, skills),
           achievements = COALESCE(?, achievements),
           github_url = COALESCE(?, github_url),
           linkedin_url = COALESCE(?, linkedin_url),
           portfolio_url = COALESCE(?, portfolio_url),
           profile_completion_percentage = ?,
           updated_at = ?`
      ).run(
        authUser.id,
        authUser.email,
        validData.fullName ?? (existing?.full_name as string) ?? authUser.fullName ?? 'Student',
        validData.college ?? (existing?.college as string) ?? 'PESITM Shivamogga',
        validData.branch ?? (existing?.branch as string) ?? 'Computer Science & Engineering',
        validData.year ?? (existing?.year as number) ?? 4,
        validData.cgpa ?? (existing?.cgpa as number) ?? 8.0,
        validData.phone ?? (existing?.phone as string) ?? '',
        validData.location ?? (existing?.location as string) ?? '',
        validData.targetRole ?? (existing?.target_role as string) ?? 'Software Developer',
        validData.targetRoles ? JSON.stringify(validData.targetRoles) : ((existing?.target_roles as string) ?? '[]'),
        validData.targetCompanies ? JSON.stringify(validData.targetCompanies) : ((existing?.target_companies as string) ?? '[]'),
        validData.skills ? JSON.stringify(validData.skills) : ((existing?.skills as string) ?? '[]'),
        validData.achievements ? JSON.stringify(validData.achievements) : ((existing?.achievements as string) ?? '[]'),
        validData.githubUrl ?? (existing?.github_url as string) ?? '',
        validData.linkedInUrl ?? (existing?.linkedin_url as string) ?? '',
        validData.portfolioUrl ?? (existing?.portfolio_url as string) ?? '',
        completion,
        nowIso,
        authUser.email,
        validData.fullName ?? null,
        validData.college ?? null,
        validData.branch ?? null,
        validData.year ?? null,
        validData.cgpa ?? null,
        validData.phone ?? null,
        validData.location ?? null,
        validData.targetRole ?? null,
        validData.targetRoles ? JSON.stringify(validData.targetRoles) : null,
        validData.targetCompanies ? JSON.stringify(validData.targetCompanies) : null,
        validData.skills ? JSON.stringify(validData.skills) : null,
        validData.achievements ? JSON.stringify(validData.achievements) : null,
        validData.githubUrl ?? null,
        validData.linkedInUrl ?? null,
        validData.portfolioUrl ?? null,
        completion,
        nowIso
      );
    } catch {}

    // 2. Persist in Supabase `profiles` when authenticated via Supabase
    const supabase = await createClient();
    const { data: { user: sbUser } } = await supabase.auth.getUser();

    let updatedSupabaseProfile: Record<string, unknown> | null = null;
    if (sbUser) {
      const dbPayload: Record<string, unknown> = {
        profile_completion_percentage: completion,
        updated_at: nowIso,
      };
      if (validData.fullName) dbPayload.full_name = validData.fullName;
      if (validData.college) dbPayload.college = validData.college;
      if (validData.branch) dbPayload.branch = validData.branch;
      if (validData.year !== undefined) dbPayload.year = validData.year;
      if (validData.cgpa !== undefined) dbPayload.cgpa = validData.cgpa;
      if (validData.phone !== undefined) dbPayload.phone = validData.phone;
      if (validData.location !== undefined) dbPayload.location = validData.location;
      if (validData.targetRole) dbPayload.target_role = validData.targetRole;
      if (validData.targetRoles) dbPayload.target_roles = validData.targetRoles;
      if (validData.targetCompanies) dbPayload.target_companies = validData.targetCompanies;
      if (validData.skills) dbPayload.skills = validData.skills;
      if (validData.achievements) dbPayload.achievements = validData.achievements;
      if (validData.githubUrl !== undefined) dbPayload.github_url = validData.githubUrl;
      if (validData.linkedInUrl !== undefined) dbPayload.linkedin_url = validData.linkedInUrl;
      if (validData.portfolioUrl !== undefined) dbPayload.portfolio_url = validData.portfolioUrl;

      const { data: updated, error } = await supabase
        .from('profiles')
        .update(dbPayload)
        .eq('id', sbUser.id)
        .select()
        .maybeSingle();

      if (error) {
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
      }
      updatedSupabaseProfile = updated;
    }

    return NextResponse.json(
      {
        success: true,
        message: 'Profile updated successfully',
        profile: updatedSupabaseProfile || {
          id: authUser.id,
          email: authUser.email,
          ...validData,
          profileCompletionPercentage: completion,
          updatedAt: nowIso,
        },
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal error updating profile';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
