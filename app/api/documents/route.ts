import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { z } from 'zod';
import { resolveVaultUser } from '@/lib/vault/resolveUser';

const UuidSchema = z.string().uuid();

export const dynamic = 'force-dynamic';

const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_EXTS = ['.pdf', '.docx', '.txt', '.png', '.jpg', '.jpeg'];
const BASE_DB_TYPES = new Set(['resume', 'cover_letter', 'certificate', 'other']);
const VALID_CATEGORIES = new Set([
  'resume',
  'cover_letter',
  'certificate',
  'academic',
  'project_report',
  'ats_report',
  'interview_report',
  'other',
]);

function sanitizeFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120);
}

function mapDbError(error: { message?: string; code?: string; details?: string; hint?: string }): {
  status: number;
  friendly: string;
} {
  const code = String(error.code || '');
  const msg = String(error.message || '').toLowerCase();

  if (code === '42P01' || msg.includes('does not exist') && msg.includes('relation')) {
    return { status: 500, friendly: 'Database table missing. Run the Documents Vault SQL migration in Supabase.' };
  }
  if (code === '42703' || (msg.includes('column') && msg.includes('does not exist'))) {
    return { status: 500, friendly: 'Database schema mismatch. Run the Documents Vault SQL migration in Supabase.' };
  }
  if (code === '42501' || msg.includes('permission denied') || msg.includes('row-level security')) {
    return { status: 403, friendly: 'Permission denied. Please sign in again or check RLS policies.' };
  }
  if (code === '22P02' || msg.includes('invalid input syntax for type uuid')) {
    return { status: 400, friendly: 'Session ID format mismatch. Please sign in again.' };
  }
  return { status: 500, friendly: 'Could not load documents from database. Please retry.' };
}

function normalizeDocumentRow(row: Record<string, any>, signedUrl: string | null) {
  const rawType = String(row.type || row.category || row.doc_type || 'other').toLowerCase();
  const normalizedType = BASE_DB_TYPES.has(rawType) ? rawType : 'other';
  return {
    id: row.id,
    user_id: row.user_id,
    name: row.name || row.file_name || row.original_name || 'Untitled Document',
    type: normalizedType,
    category: row.category || normalizedType,
    file_path: row.file_path || row.storage_path || row.file_url || '',
    mime_type: row.mime_type || 'application/octet-stream',
    size_bytes: Number(row.size_bytes || 0),
    is_primary: Boolean(row.is_primary),
    created_at: row.created_at,
    updated_at: row.updated_at || row.created_at,
    signedUrl,
  };
}

export async function GET() {
  try {
    const { supabase, storage, user } = await resolveVaultUser();
    if (!user) {
      return NextResponse.json({ error: 'Session expired, please log in again.' }, { status: 401 });
    }

    const { data, error } = await supabase
      .from('documents')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('[/api/documents] GET query error:', {
        message: error.message,
        code: error.code,
        details: error.details,
        hint: error.hint,
        userId: user.id,
      });
      const mapped = mapDbError(error);
      return NextResponse.json(
        {
          error: mapped.friendly,
          ...(process.env.NODE_ENV === 'development'
            ? { debug: { message: error.message, code: error.code, details: error.details, hint: error.hint } }
            : {}),
        },
        { status: mapped.status }
      );
    }

    const docs = await Promise.all(
      (data || []).map(async (row: Record<string, any>) => {
        const path = row.file_path || row.storage_path || '';
        let signedUrl: string | null = null;
        if (path && !String(path).startsWith('http')) {
          const { data: signed } = await storage.storage
            .from('documents')
            .createSignedUrl(path, 60);
          signedUrl = signed?.signedUrl ?? null;
        }
        return normalizeDocumentRow(row, signedUrl);
      })
    );

    const counts = docs.reduce(
      (acc, d) => {
        acc.all += 1;
        acc[d.type] = (acc[d.type] || 0) + 1;
        return acc;
      },
      { all: 0, resume: 0, cover_letter: 0, certificate: 0, other: 0 } as Record<string, number>
    );

    return NextResponse.json({ documents: docs, counts });
  } catch (err) {
    console.error('[/api/documents] GET fatal error:', err);
    return NextResponse.json({ error: 'Failed to load documents.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { supabase, storage, user } = await resolveVaultUser();
    if (!user) {
      return NextResponse.json({ error: 'Session expired, please log in again.' }, { status: 401 });
    }

    const formData = await req.formData();
    const file = formData.get('file');
    const rawCategory = String(formData.get('type') || 'resume').toLowerCase();
    const normalizedCategory = VALID_CATEGORIES.has(rawCategory) ? rawCategory : 'other';
    const dbType = BASE_DB_TYPES.has(normalizedCategory) ? normalizedCategory : 'other';
    const customName = String(formData.get('name') || '').trim();
    const replaceIdRaw = formData.get('replaceId');
    const replaceId = replaceIdRaw ? String(replaceIdRaw).trim() : null;

    if (!file || !(file instanceof Blob)) {
      return NextResponse.json({ error: 'Please select a file to upload.' }, { status: 400 });
    }

    const originalName = customName || (file as File).name || 'document';
    const lower = ((file as File).name || originalName).toLowerCase();
    if (!ALLOWED_EXTS.some((ext) => lower.endsWith(ext))) {
      return NextResponse.json(
        { error: 'Unsupported file type. Allowed: PDF, DOCX, TXT, PNG, JPG.' },
        { status: 400 }
      );
    }

    if (file.size > MAX_FILE_BYTES) {
      return NextResponse.json({ error: 'File exceeds the 5 MB limit.' }, { status: 400 });
    }

    const safeName = sanitizeFilename((file as File).name || originalName);
    const filePath = `${user.id}/${crypto.randomUUID()}-${safeName}`;
    const buffer = Buffer.from(await file.arrayBuffer());
    const mimeType = file.type || 'application/octet-stream';

    if (replaceId) {
      const idCheck = UuidSchema.safeParse(replaceId);
      if (!idCheck.success) {
        return NextResponse.json({ error: 'Invalid replace document id.' }, { status: 400 });
      }
      const { data: existing, error: fetchErr } = await supabase
        .from('documents')
        .select('*')
        .eq('id', replaceId)
        .eq('user_id', user.id)
        .maybeSingle();

      if (fetchErr || !existing) {
        return NextResponse.json({ error: 'Document to replace was not found.' }, { status: 404 });
      }

      const { error: uploadErr } = await storage.storage
        .from('documents')
        .upload(filePath, buffer, { contentType: mimeType, upsert: false });

      if (uploadErr) {
        console.error('[/api/documents] Replace storage error:', uploadErr);
        return NextResponse.json({ error: 'Could not upload replacement file.' }, { status: 500 });
      }

      const { data: updated, error: updateErr } = await supabase
        .from('documents')
        .update({
          name: originalName,
          file_path: filePath,
          mime_type: mimeType,
          size_bytes: file.size,
        })
        .eq('id', replaceId)
        .eq('user_id', user.id)
        .select('*')
        .single();

      if (updateErr) {
        await storage.storage.from('documents').remove([filePath]);
        return NextResponse.json({ error: 'Could not update document record.' }, { status: 500 });
      }

      const oldPath = existing.file_path || existing.storage_path;
      if (oldPath) {
        await storage.storage.from('documents').remove([oldPath]);
      }

      const { data: signed } = await storage.storage.from('documents').createSignedUrl(filePath, 60);
      return NextResponse.json({ document: normalizeDocumentRow(updated, signed?.signedUrl ?? null) });
    }

    const { error: uploadErr } = await storage.storage
      .from('documents')
      .upload(filePath, buffer, {
        contentType: mimeType,
        upsert: false,
      });

    if (uploadErr) {
      console.error('[/api/documents] Storage upload error:', uploadErr);
      const msg =
        process.env.NODE_ENV === 'development'
          ? `Storage upload failed: ${uploadErr.message}`
          : 'Could not upload file to secure storage. Please try again.';
      return NextResponse.json({ error: msg }, { status: 500 });
    }

    let inserted: Record<string, any> | null = null;
    let dbErr: { message?: string; code?: string; details?: string; hint?: string } | null = null;

    const primaryInsert = await supabase
      .from('documents')
      .insert({
        user_id: user.id,
        name: originalName,
        type: dbType,
        file_path: filePath,
        mime_type: mimeType,
        size_bytes: file.size,
        is_primary: false,
      })
      .select('*')
      .single();

    inserted = primaryInsert.data;
    dbErr = primaryInsert.error;

    // Fallback for legacy 20261007_documents_schema columns if unified migration hasn't run yet
    if (dbErr && (dbErr.code === '42703' || String(dbErr.message || '').includes('column'))) {
      const legacyInsert = await supabase
        .from('documents')
        .insert({
          user_id: user.id,
          file_name: originalName,
          doc_type: dbType,
          file_url: filePath,
        })
        .select('*')
        .single();
      inserted = legacyInsert.data;
      dbErr = legacyInsert.error;
    }

    if (dbErr || !inserted) {
      await storage.storage.from('documents').remove([filePath]);
      console.error('[/api/documents] Database insert error:', dbErr);
      const mapped = mapDbError(dbErr || {});
      return NextResponse.json(
        {
          error: mapped.friendly,
          ...(process.env.NODE_ENV === 'development' && dbErr
            ? { debug: { message: dbErr.message, code: dbErr.code, details: dbErr.details, hint: dbErr.hint } }
            : {}),
        },
        { status: mapped.status }
      );
    }

    const { data: signed } = await storage.storage
      .from('documents')
      .createSignedUrl(filePath, 60);

    return NextResponse.json(
      { document: normalizeDocumentRow(inserted, signed?.signedUrl ?? null) },
      { status: 201 }
    );
  } catch (err) {
    console.error('[/api/documents] POST error:', err);
    return NextResponse.json({ error: 'Upload failed. Please try again.' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { supabase, storage, user } = await resolveVaultUser();
    if (!user) {
      return NextResponse.json({ error: 'Session expired, please log in again.' }, { status: 401 });
    }

    const body = await req.json();
    const idParsed = UuidSchema.safeParse(body?.id);
    if (!idParsed.success) {
      return NextResponse.json({ error: 'Invalid document id. Expected a valid UUID.' }, { status: 400 });
    }
    const id = idParsed.data;

    if (body.is_primary === true) {
      await supabase
        .from('documents')
        .update({ is_primary: false })
        .eq('user_id', user.id)
        .eq('type', 'resume');
    }

    const updates: Record<string, unknown> = {};
    if (typeof body.name === 'string' && body.name.trim()) {
      updates.name = body.name.trim().slice(0, 120);
    }
    if (typeof body.is_primary === 'boolean') {
      updates.is_primary = body.is_primary;
    }

    const { data, error } = await supabase
      .from('documents')
      .update(updates)
      .eq('id', id)
      .eq('user_id', user.id)
      .select('*')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    const path = data?.file_path || data?.storage_path;
    let signedUrl: string | null = null;
    if (path) {
      const { data: signed } = await storage.storage
        .from('documents')
        .createSignedUrl(path, 60);
      signedUrl = signed?.signedUrl ?? null;
    }

    return NextResponse.json({ document: normalizeDocumentRow(data, signedUrl) });
  } catch (err) {
    console.error('[/api/documents] PATCH error:', err);
    return NextResponse.json({ error: 'Failed to update document.' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { supabase, storage, user } = await resolveVaultUser();
    if (!user) {
      return NextResponse.json({ error: 'Session expired, please log in again.' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const idParsed = UuidSchema.safeParse(searchParams.get('id'));
    if (!idParsed.success) {
      return NextResponse.json({ error: 'Invalid document id. Expected a valid UUID.' }, { status: 400 });
    }
    const id = idParsed.data;

    const { data: existing } = await supabase
      .from('documents')
      .select('*')
      .eq('id', id)
      .eq('user_id', user.id)
      .maybeSingle();

    const path = existing?.file_path || existing?.storage_path;
    if (path) {
      await storage.storage.from('documents').remove([path]);
    }

    await supabase
      .from('documents')
      .delete()
      .eq('id', id)
      .eq('user_id', user.id);

    return NextResponse.json({ success: true, id });
  } catch (err) {
    console.error('[/api/documents] DELETE error:', err);
    return NextResponse.json({ error: 'Failed to delete document.' }, { status: 500 });
  }
}
