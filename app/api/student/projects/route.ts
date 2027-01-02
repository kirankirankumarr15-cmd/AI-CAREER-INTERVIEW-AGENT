import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/utils/supabase/server';
import { getAuthenticatedUser } from '@/lib/auth/serverAuth';
import { getSqliteDb } from '@/lib/db/nodeDb';
import crypto from 'crypto';

export const dynamic = 'force-dynamic';

const CreateProjectSchema = z.object({
  title: z.string().min(2).max(200),
  description: z.string().min(2).max(2000),
  techStack: z.array(z.string()).default([]),
  architectureSummary: z.string().max(1000).optional(),
  studentContribution: z.string().max(1000).optional(),
  githubUrl: z.string().max(500).optional(),
  liveUrl: z.string().max(500).optional(),
  verificationStatus: z.enum(['Verified', 'Unverified', 'Needs Review']).optional().default('Unverified'),
});

const UpdateProjectSchema = z.object({
  id: z.string().min(1).max(120),
  title: z.string().min(2).max(200).optional(),
  description: z.string().min(2).max(2000).optional(),
  techStack: z.array(z.string()).optional(),
  architectureSummary: z.string().max(1000).optional(),
  studentContribution: z.string().max(1000).optional(),
  githubUrl: z.string().max(500).optional(),
  liveUrl: z.string().max(500).optional(),
  verificationStatus: z.enum(['Verified', 'Unverified', 'Needs Review']).optional(),
});

function ensureLocalProjectsTable() {
  const db = getSqliteDb();
  db.exec(`
    CREATE TABLE IF NOT EXISTS local_student_projects (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      tech_stack TEXT NOT NULL DEFAULT '[]',
      architecture_summary TEXT,
      student_contribution TEXT,
      github_url TEXT,
      live_url TEXT,
      verification_status TEXT NOT NULL DEFAULT 'Unverified',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_lsp_user ON local_student_projects(user_id, created_at);
  `);
  return db;
}

function rowToProject(r: Record<string, unknown>) {
  let techStack: string[] = [];
  try {
    if (Array.isArray(r.tech_stack)) techStack = r.tech_stack.map(String);
    else if (typeof r.tech_stack === 'string') techStack = JSON.parse(r.tech_stack);
  } catch {}
  return {
    id: String(r.id),
    userId: String(r.user_id),
    title: String(r.title || ''),
    description: String(r.description || ''),
    techStack,
    architectureSummary: r.architecture_summary ? String(r.architecture_summary) : '',
    studentContribution: r.student_contribution ? String(r.student_contribution) : '',
    githubUrl: r.github_url ? String(r.github_url) : '',
    liveUrl: r.live_url ? String(r.live_url) : '',
    verificationStatus: (r.verification_status ? String(r.verification_status) : 'Unverified') as
      | 'Verified'
      | 'Unverified'
      | 'Needs Review',
    createdAt: String(r.created_at || ''),
    updatedAt: String(r.updated_at || r.created_at || ''),
  };
}

export async function GET() {
  try {
    const supabase = await createClient();
    const { data: { user: sbUser } } = await supabase.auth.getUser();
    const authUser = sbUser ? { id: sbUser.id } : await getAuthenticatedUser();
    if (!authUser) return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 });

    if (sbUser) {
      const { data, error } = await supabase
        .from('projects')
        .select('*')
        .eq('user_id', sbUser.id)
        .order('created_at', { ascending: false });
      if (!error && Array.isArray(data)) {
        return NextResponse.json(
          { projects: data.map((r) => rowToProject(r as Record<string, unknown>)) },
          { headers: { 'Cache-Control': 'no-store' } }
        );
      }
    }

    const db = ensureLocalProjectsTable();
    const rows = db
      .prepare('SELECT * FROM local_student_projects WHERE user_id = ? ORDER BY created_at DESC')
      .all(authUser.id) as Array<Record<string, unknown>>;

    return NextResponse.json(
      { projects: rows.map(rowToProject) },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load projects' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user: sbUser } } = await supabase.auth.getUser();
    const authUser = sbUser ? { id: sbUser.id } : await getAuthenticatedUser();
    if (!authUser) return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 });

    const parsed = CreateProjectSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid project payload', details: parsed.error.flatten() }, { status: 400 });
    }

    const nowIso = new Date().toISOString();
    const id = crypto.randomUUID();

    if (sbUser) {
      const { data, error } = await supabase
        .from('projects')
        .insert({
          id,
          user_id: sbUser.id,
          title: parsed.data.title.trim(),
          description: parsed.data.description.trim(),
          tech_stack: parsed.data.techStack,
          architecture_summary: parsed.data.architectureSummary || null,
          student_contribution: parsed.data.studentContribution || null,
          github_url: parsed.data.githubUrl || null,
          live_url: parsed.data.liveUrl || null,
          verification_status: parsed.data.verificationStatus,
        })
        .select('*')
        .single();
      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      return NextResponse.json(
        { project: rowToProject(data as Record<string, unknown>) },
        { status: 201, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const db = ensureLocalProjectsTable();
    db.prepare(
      `INSERT INTO local_student_projects (
         id, user_id, title, description, tech_stack, architecture_summary,
         student_contribution, github_url, live_url, verification_status, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      authUser.id,
      parsed.data.title.trim(),
      parsed.data.description.trim(),
      JSON.stringify(parsed.data.techStack),
      parsed.data.architectureSummary || '',
      parsed.data.studentContribution || '',
      parsed.data.githubUrl || '',
      parsed.data.liveUrl || '',
      parsed.data.verificationStatus,
      nowIso,
      nowIso
    );

    const saved = db.prepare('SELECT * FROM local_student_projects WHERE id = ?').get(id) as Record<string, unknown>;
    return NextResponse.json(
      { project: rowToProject(saved) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to create project' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user: sbUser } } = await supabase.auth.getUser();
    const authUser = sbUser ? { id: sbUser.id } : await getAuthenticatedUser();
    if (!authUser) return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 });

    const parsed = UpdateProjectSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid project update payload', details: parsed.error.flatten() }, { status: 400 });
    }

    const nowIso = new Date().toISOString();
    const d = parsed.data;

    if (sbUser) {
      const updateFields: Record<string, unknown> = { updated_at: nowIso };
      if (d.title !== undefined) updateFields.title = d.title.trim();
      if (d.description !== undefined) updateFields.description = d.description.trim();
      if (d.techStack !== undefined) updateFields.tech_stack = d.techStack;
      if (d.architectureSummary !== undefined) updateFields.architecture_summary = d.architectureSummary;
      if (d.studentContribution !== undefined) updateFields.student_contribution = d.studentContribution;
      if (d.githubUrl !== undefined) updateFields.github_url = d.githubUrl;
      if (d.liveUrl !== undefined) updateFields.live_url = d.liveUrl;
      if (d.verificationStatus !== undefined) updateFields.verification_status = d.verificationStatus;

      const { data, error } = await supabase
        .from('projects')
        .update(updateFields)
        .eq('id', d.id)
        .eq('user_id', sbUser.id)
        .select('*')
        .maybeSingle();

      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      if (!data) return NextResponse.json({ error: 'Project not found' }, { status: 404 });

      return NextResponse.json(
        { project: rowToProject(data as Record<string, unknown>) },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const db = ensureLocalProjectsTable();
    const existing = db
      .prepare('SELECT * FROM local_student_projects WHERE id = ? AND user_id = ?')
      .get(d.id, authUser.id) as Record<string, unknown> | undefined;

    if (!existing) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 });
    }

    db.prepare(
      `UPDATE local_student_projects SET
         title = ?,
         description = ?,
         tech_stack = ?,
         architecture_summary = ?,
         student_contribution = ?,
         github_url = ?,
         live_url = ?,
         verification_status = ?,
         updated_at = ?
       WHERE id = ? AND user_id = ?`
    ).run(
      d.title !== undefined ? d.title.trim() : String(existing.title),
      d.description !== undefined ? d.description.trim() : String(existing.description),
      d.techStack !== undefined ? JSON.stringify(d.techStack) : String(existing.tech_stack || '[]'),
      d.architectureSummary !== undefined ? d.architectureSummary : String(existing.architecture_summary || ''),
      d.studentContribution !== undefined ? d.studentContribution : String(existing.student_contribution || ''),
      d.githubUrl !== undefined ? d.githubUrl : String(existing.github_url || ''),
      d.liveUrl !== undefined ? d.liveUrl : String(existing.live_url || ''),
      d.verificationStatus !== undefined ? d.verificationStatus : String(existing.verification_status || 'Unverified'),
      nowIso,
      d.id,
      authUser.id
    );

    const updated = db.prepare('SELECT * FROM local_student_projects WHERE id = ?').get(d.id) as Record<string, unknown>;
    return NextResponse.json(
      { project: rowToProject(updated) },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to update project' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user: sbUser } } = await supabase.auth.getUser();
    const authUser = sbUser ? { id: sbUser.id } : await getAuthenticatedUser();
    if (!authUser) return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 });

    const id = req.nextUrl.searchParams.get('id') || (await req.json().catch(() => ({})))?.id;
    if (!id || typeof id !== 'string') {
      return NextResponse.json({ error: 'Project id is required' }, { status: 400 });
    }

    if (sbUser) {
      const { error } = await supabase
        .from('projects')
        .delete()
        .eq('id', id)
        .eq('user_id', sbUser.id);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ ok: true, deletedId: id }, { headers: { 'Cache-Control': 'no-store' } });
    }

    const db = ensureLocalProjectsTable();
    db.prepare('DELETE FROM local_student_projects WHERE id = ? AND user_id = ?').run(id, authUser.id);
    return NextResponse.json({ ok: true, deletedId: id }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to delete project' },
      { status: 500 }
    );
  }
}
