import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/utils/supabase/server';
import { getAuthenticatedUser } from '@/lib/auth/serverAuth';
import { getSqliteDb } from '@/lib/db/nodeDb';
import crypto from 'crypto';

export const dynamic = 'force-dynamic';

const CreateAssignmentSchema = z.object({
  weekNumber: z.number().int().min(1).max(52).default(1),
  title: z.string().min(2).max(200),
  description: z.string().max(1000).optional().default(''),
  category: z.string().max(80).optional().default('General'),
  dueDate: z.string().nullable().optional(),
});

const UpdateAssignmentSchema = z.object({
  id: z.string().min(1).max(120),
  weekNumber: z.number().int().min(1).max(52).optional(),
  title: z.string().min(2).max(200).optional(),
  description: z.string().max(1000).optional(),
  category: z.string().max(80).optional(),
  status: z.enum(['pending', 'in_progress', 'completed']).optional(),
  dueDate: z.string().nullable().optional(),
});

function ensureWeeklyAssignmentsTable() {
  const db = getSqliteDb();
  db.exec(`
    CREATE TABLE IF NOT EXISTS weekly_assignments (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      week_number INTEGER NOT NULL DEFAULT 1,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'General',
      due_date TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      completed_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_wa_user ON weekly_assignments(user_id, week_number, updated_at);
  `);
  return db;
}

function rowToClient(r: Record<string, unknown>) {
  return {
    id: String(r.id),
    userId: String(r.user_id),
    weekNumber: Number(r.week_number ?? 1),
    title: String(r.title || ''),
    description: String(r.description || ''),
    category: String(r.category || 'General'),
    dueDate: r.due_date ? String(r.due_date) : null,
    status: String(r.status || 'pending') as 'pending' | 'in_progress' | 'completed',
    completedAt: r.completed_at ? String(r.completed_at) : null,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

export async function GET() {
  try {
    const supabase = await createClient();
    const { data: { user: sbUser } } = await supabase.auth.getUser();
    const authUser = sbUser ? { id: sbUser.id } : await getAuthenticatedUser();
    if (!authUser) return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 });

    if (sbUser) {
      try {
        const { data, error } = await supabase
          .from('weekly_assignments')
          .select('*')
          .eq('user_id', sbUser.id)
          .order('week_number', { ascending: true })
          .order('updated_at', { ascending: false });
        if (!error && Array.isArray(data)) {
          return NextResponse.json(
            { assignments: data.map((r) => rowToClient(r as Record<string, unknown>)) },
            { headers: { 'Cache-Control': 'no-store' } }
          );
        }
      } catch {}
    }

    const db = ensureWeeklyAssignmentsTable();
    const rows = db
      .prepare('SELECT * FROM weekly_assignments WHERE user_id = ? ORDER BY week_number ASC, updated_at DESC')
      .all(authUser.id) as Array<Record<string, unknown>>;

    return NextResponse.json(
      { assignments: rows.map(rowToClient) },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load assignments' },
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

    const parsed = CreateAssignmentSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid assignment payload', details: parsed.error.flatten() }, { status: 400 });
    }

    const nowIso = new Date().toISOString();
    const id = crypto.randomUUID();
    const record = {
      id,
      user_id: authUser.id,
      week_number: parsed.data.weekNumber,
      title: parsed.data.title.trim(),
      description: parsed.data.description.trim(),
      category: parsed.data.category.trim(),
      due_date: parsed.data.dueDate || null,
      status: 'pending',
      completed_at: null,
      created_at: nowIso,
      updated_at: nowIso,
    };

    const db = ensureWeeklyAssignmentsTable();
    db.prepare(
      `INSERT INTO weekly_assignments (id, user_id, week_number, title, description, category, due_date, status, completed_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      record.id,
      record.user_id,
      record.week_number,
      record.title,
      record.description,
      record.category,
      record.due_date,
      record.status,
      record.completed_at,
      record.created_at,
      record.updated_at
    );

    if (sbUser) {
      try {
        const { data: sbRow, error: sbErr } = await supabase
          .from('weekly_assignments')
          .insert(record)
          .select()
          .single();
        if (sbErr) throw sbErr;
        return NextResponse.json({ assignment: rowToClient(sbRow as Record<string, unknown>) }, { status: 201 });
      } catch {
        // Fallback already persisted in SQLite if remote table missing
      }
    }

    return NextResponse.json({ assignment: rowToClient(record) }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to create assignment' },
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

    const parsed = UpdateAssignmentSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid update payload' }, { status: 400 });
    }

    const nowIso = new Date().toISOString();
    const updates: Record<string, unknown> = { updated_at: nowIso };
    if (parsed.data.weekNumber !== undefined) updates.week_number = parsed.data.weekNumber;
    if (parsed.data.title !== undefined) updates.title = parsed.data.title.trim();
    if (parsed.data.description !== undefined) updates.description = parsed.data.description.trim();
    if (parsed.data.category !== undefined) updates.category = parsed.data.category.trim();
    if (parsed.data.dueDate !== undefined) updates.due_date = parsed.data.dueDate;
    if (parsed.data.status !== undefined) {
      updates.status = parsed.data.status;
      updates.completed_at = parsed.data.status === 'completed' ? nowIso : null;
    }

    const db = ensureWeeklyAssignmentsTable();
    const existing = db
      .prepare('SELECT * FROM weekly_assignments WHERE id = ? AND user_id = ?')
      .get(parsed.data.id, authUser.id) as Record<string, unknown> | undefined;

    if (existing) {
      const merged = { ...existing, ...updates };
      db.prepare(
        `UPDATE weekly_assignments SET week_number=?, title=?, description=?, category=?, due_date=?, status=?, completed_at=?, updated_at=? WHERE id=? AND user_id=?`
      ).run(
        merged.week_number,
        merged.title,
        merged.description,
        merged.category,
        merged.due_date,
        merged.status,
        merged.completed_at,
        nowIso,
        parsed.data.id,
        authUser.id
      );
    }

    if (sbUser) {
      try {
        const { data: sbRow, error: sbErr } = await supabase
          .from('weekly_assignments')
          .update(updates)
          .eq('id', parsed.data.id)
          .eq('user_id', sbUser.id)
          .select()
          .maybeSingle();
        if (!sbErr && sbRow) {
          return NextResponse.json({ assignment: rowToClient(sbRow as Record<string, unknown>) });
        }
      } catch {}
    }

    const updatedLocal = db
      .prepare('SELECT * FROM weekly_assignments WHERE id = ? AND user_id = ?')
      .get(parsed.data.id, authUser.id) as Record<string, unknown> | undefined;

    if (!updatedLocal) {
      return NextResponse.json({ error: 'Assignment not found' }, { status: 404 });
    }
    return NextResponse.json({ assignment: rowToClient(updatedLocal) });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to update assignment' },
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

    const id = new URL(req.url).searchParams.get('id');
    if (!id) return NextResponse.json({ error: 'Assignment id is required' }, { status: 400 });

    const db = ensureWeeklyAssignmentsTable();
    db.prepare('DELETE FROM weekly_assignments WHERE id = ? AND user_id = ?').run(id, authUser.id);

    if (sbUser) {
      try {
        await supabase
          .from('weekly_assignments')
          .delete()
          .eq('id', id)
          .eq('user_id', sbUser.id);
      } catch {}
    }

    return NextResponse.json({ ok: true, deletedId: id });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to delete assignment' },
      { status: 500 }
    );
  }
}
