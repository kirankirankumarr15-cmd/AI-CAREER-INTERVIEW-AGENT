import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { z } from 'zod';
import { resolveVaultUser, isLocalVaultAllowed } from '@/lib/vault/resolveUser';
import { serializeError } from '@/lib/vault/errors';
import { localVaultStore } from '@/lib/vault/localVaultStore';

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

function buildErrorResponse(
  routeTag: string,
  userId: string | null,
  err: unknown,
  fallbackStatus = 500,
  fallbackFriendly = 'Could not complete documents request. Please retry.'
) {
  const serialized = serializeError(err);
  console.error(`[${routeTag}]`, { userId, error: serialized });

  const code = serialized.code || '';
  const msg = serialized.message.toLowerCase();

  let status = serialized.status || fallbackStatus;
  let friendly = fallbackFriendly;
  let errorCode = code || 'DOC_ERROR';

  if (code === '42P01' || (msg.includes('does not exist') && msg.includes('relation'))) {
    status = 500;
    errorCode = 'TABLE_MISSING';
    friendly = 'Database table "documents" is missing. Run the Documents Vault SQL migration in Supabase.';
  } else if (code === '42703' || (msg.includes('column') && msg.includes('does not exist'))) {
    status = 500;
    errorCode = 'SCHEMA_MISMATCH';
    friendly = 'Database schema mismatch on "documents". Run the Documents Vault SQL migration in Supabase.';
  } else if (code === '42501' || msg.includes('permission denied') || msg.includes('row-level security')) {
    status = 403;
    errorCode = 'PERMISSION_DENIED';
    friendly = 'Permission denied by database policy. Please sign in again.';
  } else if (code === 'NoSuchBucket' || msg.includes('bucket not found')) {
    status = 500;
    errorCode = 'BUCKET_MISSING';
    friendly = 'Private Storage bucket "documents" does not exist in Supabase. Run the SQL migration to create it.';
  } else if (code === '22P02' || msg.includes('invalid input syntax for type uuid')) {
    status = 400;
    errorCode = 'INVALID_UUID';
    friendly = 'Session or document ID is not a valid UUID. Please sign in again.';
  }

  return NextResponse.json(
    {
      error: friendly,
      code: errorCode,
      ...(process.env.NODE_ENV !== 'production' ? { debug: serialized } : {}),
    },
    { status }
  );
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
  let activeUserId: string | null = null;
  try {
    const { supabase, storage, user, authError, mode } = await resolveVaultUser();
    if (!user) {
      const serializedAuth = authError ? serializeError(authError) : null;
      if (serializedAuth) console.error('[GET /api/documents] Auth error:', serializedAuth);
      return NextResponse.json(
        {
          error: 'Session expired, please log in again.',
          code: 'UNAUTHENTICATED',
          ...(process.env.NODE_ENV !== 'production' && serializedAuth ? { debug: serializedAuth } : {}),
        },
        { status: 401 }
      );
    }
    activeUserId = user.id;

    const buildResponse = (docs: Array<ReturnType<typeof normalizeDocumentRow>>) => {
      const counts = docs.reduce(
        (acc, d) => {
          acc.all += 1;
          acc[d.type] = (acc[d.type] || 0) + 1;
          return acc;
        },
        { all: 0, resume: 0, cover_letter: 0, certificate: 0, other: 0 } as Record<string, number>
      );
      return NextResponse.json({ documents: docs, counts });
    };

    if (mode === 'local') {
      const localDocs = localVaultStore
        .list(user.id)
        .map((d) => normalizeDocumentRow(d, `/api/documents/${encodeURIComponent(d.id)}/file?mode=preview`));
      return buildResponse(localDocs);
    }

    const { data, error } = await supabase
      .from('documents')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    if (error) {
      if (isLocalVaultAllowed()) {
        const msg = serializeError(error).message.toLowerCase();
        if (msg.includes('fetch failed') || msg.includes('timeout')) {
          const localDocs = localVaultStore
            .list(user.id)
            .map((d) => normalizeDocumentRow(d, `/api/documents/${encodeURIComponent(d.id)}/file?mode=preview`));
          return buildResponse(localDocs);
        }
      }
      return buildErrorResponse('GET /api/documents', user.id, error, 500, 'Could not load documents from database.');
    }

    const docs = await Promise.all(
      (data || []).map(async (row: Record<string, any>) => {
        const path = row.file_path || row.storage_path || '';
        let signedUrl: string | null = null;
        if (path && !String(path).startsWith('http')) {
          const { data: signed, error: signErr } = await storage.storage
            .from('documents')
            .createSignedUrl(path, 60);
          if (signErr) {
            console.error('[GET /api/documents] createSignedUrl warning:', {
              userId: user.id,
              error: serializeError(signErr),
            });
          }
          signedUrl = signed?.signedUrl ?? null;
        }
        return normalizeDocumentRow(row, signedUrl);
      })
    );

    return buildResponse(docs);
  } catch (err) {
    return buildErrorResponse('GET /api/documents', activeUserId, err, 500, 'Failed to load documents.');
  }
}

export async function POST(req: NextRequest) {
  let activeUserId: string | null = null;
  try {
    const { supabase, storage, user, mode } = await resolveVaultUser();
    if (!user) {
      return NextResponse.json(
        { error: 'Session expired, please log in again.', code: 'UNAUTHENTICATED' },
        { status: 401 }
      );
    }
    activeUserId = user.id;

    const formData = await req.formData();
    const file = formData.get('file');
    const rawCategory = String(formData.get('type') || 'resume').toLowerCase();
    const normalizedCategory = VALID_CATEGORIES.has(rawCategory) ? rawCategory : 'other';
    const dbType = BASE_DB_TYPES.has(normalizedCategory) ? normalizedCategory : 'other';
    const customName = String(formData.get('name') || '').trim();
    const replaceIdRaw = formData.get('replaceId');
    const replaceId = replaceIdRaw ? String(replaceIdRaw).trim() : null;

    if (!file || !(file instanceof Blob)) {
      return NextResponse.json({ error: 'Please select a file to upload.', code: 'MISSING_FILE' }, { status: 400 });
    }

    const originalName = customName || (file as File).name || 'document';
    const lower = ((file as File).name || originalName).toLowerCase();
    if (!ALLOWED_EXTS.some((ext) => lower.endsWith(ext))) {
      return NextResponse.json(
        { error: 'Unsupported file type. Allowed: PDF, DOCX, TXT, PNG, JPG.', code: 'INVALID_FILE_TYPE' },
        { status: 400 }
      );
    }

    if (file.size > MAX_FILE_BYTES) {
      return NextResponse.json({ error: 'File exceeds the 5 MB limit.', code: 'FILE_TOO_LARGE' }, { status: 400 });
    }

    const safeName = sanitizeFilename((file as File).name || originalName);
    const filePath = `${user.id}/${crypto.randomUUID()}-${safeName}`;
    const buffer = Buffer.from(await file.arrayBuffer());
    const mimeType = file.type || 'application/octet-stream';

    if (mode === 'local') {
      if (replaceId) {
        const idCheck = UuidSchema.safeParse(replaceId);
        if (!idCheck.success) {
          return NextResponse.json({ error: 'Invalid replace document id.', code: 'INVALID_UUID' }, { status: 400 });
        }
        const existing = localVaultStore.getById(replaceId, user.id);
        if (!existing) {
          return NextResponse.json({ error: 'Document to replace was not found.', code: 'NOT_FOUND' }, { status: 404 });
        }
        const savedRel = localVaultStore.saveFileBuffer(filePath, buffer);
        const updated = localVaultStore.update({
          id: replaceId,
          userId: user.id,
          name: originalName,
          filePath: savedRel,
          mimeType,
          sizeBytes: file.size,
        });
        if (existing.file_path) localVaultStore.removeFile(existing.file_path);
        return NextResponse.json({
          document: normalizeDocumentRow(
            updated || existing,
            `/api/documents/${encodeURIComponent(replaceId)}/file?mode=preview`
          ),
        });
      }

      const savedRel = localVaultStore.saveFileBuffer(filePath, buffer);
      const inserted = localVaultStore.insert({
        userId: user.id,
        name: originalName,
        type: dbType,
        category: normalizedCategory,
        filePath: savedRel,
        mimeType,
        sizeBytes: file.size,
      });
      return NextResponse.json(
        {
          document: normalizeDocumentRow(
            inserted,
            `/api/documents/${encodeURIComponent(inserted.id)}/file?mode=preview`
          ),
        },
        { status: 201 }
      );
    }

    if (replaceId) {
      const idCheck = UuidSchema.safeParse(replaceId);
      if (!idCheck.success) {
        return NextResponse.json({ error: 'Invalid replace document id.', code: 'INVALID_UUID' }, { status: 400 });
      }
      const { data: existing, error: fetchErr } = await supabase
        .from('documents')
        .select('*')
        .eq('id', replaceId)
        .eq('user_id', user.id)
        .maybeSingle();

      if (fetchErr) {
        return buildErrorResponse('POST /api/documents (replace lookup)', user.id, fetchErr);
      }
      if (!existing) {
        return NextResponse.json({ error: 'Document to replace was not found.', code: 'NOT_FOUND' }, { status: 404 });
      }

      const { error: uploadErr } = await storage.storage
        .from('documents')
        .upload(filePath, buffer, { contentType: mimeType, upsert: false });

      if (uploadErr) {
        return buildErrorResponse('POST /api/documents (replace upload)', user.id, uploadErr, 500, 'Could not upload replacement file.');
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
        return buildErrorResponse('POST /api/documents (replace db)', user.id, updateErr, 500, 'Could not update document record.');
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
      return buildErrorResponse('POST /api/documents (storage)', user.id, uploadErr, 500, 'Could not upload file to secure storage.');
    }

    let inserted: Record<string, any> | null = null;
    let dbErr: unknown = null;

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

    if (dbErr && serializeError(dbErr).code === '42703') {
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
      return buildErrorResponse('POST /api/documents (db insert)', user.id, dbErr, 500, 'Could not save document record.');
    }

    const { data: signed } = await storage.storage
      .from('documents')
      .createSignedUrl(filePath, 60);

    return NextResponse.json(
      { document: normalizeDocumentRow(inserted, signed?.signedUrl ?? null) },
      { status: 201 }
    );
  } catch (err) {
    return buildErrorResponse('POST /api/documents', activeUserId, err, 500, 'Upload failed. Please try again.');
  }
}

export async function PATCH(req: NextRequest) {
  let activeUserId: string | null = null;
  try {
    const { supabase, storage, user, mode } = await resolveVaultUser();
    if (!user) {
      return NextResponse.json({ error: 'Session expired, please log in again.', code: 'UNAUTHENTICATED' }, { status: 401 });
    }
    activeUserId = user.id;

    const body = await req.json();
    const idParsed = UuidSchema.safeParse(body?.id);
    if (!idParsed.success) {
      return NextResponse.json({ error: 'Invalid document id. Expected a valid UUID.', code: 'INVALID_UUID' }, { status: 400 });
    }
    const id = idParsed.data;

    if (mode === 'local') {
      const updated = localVaultStore.update({
        id,
        userId: user.id,
        name: typeof body.name === 'string' && body.name.trim() ? body.name.trim().slice(0, 120) : undefined,
        isPrimary: typeof body.is_primary === 'boolean' ? body.is_primary : undefined,
      });
      if (!updated) {
        return NextResponse.json({ error: 'Document not found.', code: 'NOT_FOUND' }, { status: 404 });
      }
      return NextResponse.json({
        document: normalizeDocumentRow(updated, `/api/documents/${encodeURIComponent(id)}/file?mode=preview`),
      });
    }

    if (body.is_primary === true) {
      const { error: resetErr } = await supabase
        .from('documents')
        .update({ is_primary: false })
        .eq('user_id', user.id)
        .eq('type', 'resume');
      if (resetErr) {
        return buildErrorResponse('PATCH /api/documents (reset primary)', user.id, resetErr);
      }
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
      return buildErrorResponse('PATCH /api/documents', user.id, error, 400, 'Failed to update document.');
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
    return buildErrorResponse('PATCH /api/documents', activeUserId, err, 500, 'Failed to update document.');
  }
}

export async function DELETE(req: NextRequest) {
  let activeUserId: string | null = null;
  try {
    const { supabase, storage, user, mode } = await resolveVaultUser();
    if (!user) {
      return NextResponse.json({ error: 'Session expired, please log in again.', code: 'UNAUTHENTICATED' }, { status: 401 });
    }
    activeUserId = user.id;

    const { searchParams } = new URL(req.url);
    const idParsed = UuidSchema.safeParse(searchParams.get('id'));
    if (!idParsed.success) {
      return NextResponse.json({ error: 'Invalid document id. Expected a valid UUID.', code: 'INVALID_UUID' }, { status: 400 });
    }
    const id = idParsed.data;

    if (mode === 'local') {
      const removed = localVaultStore.delete(id, user.id);
      if (!removed) {
        return NextResponse.json({ error: 'Document not found.', code: 'NOT_FOUND' }, { status: 404 });
      }
      return NextResponse.json({ success: true, id });
    }

    const { data: existing, error: fetchErr } = await supabase
      .from('documents')
      .select('*')
      .eq('id', id)
      .eq('user_id', user.id)
      .maybeSingle();

    if (fetchErr) {
      return buildErrorResponse('DELETE /api/documents (lookup)', user.id, fetchErr);
    }

    const path = existing?.file_path || existing?.storage_path;
    if (path) {
      const { error: rmErr } = await storage.storage.from('documents').remove([path]);
      if (rmErr) {
        console.error('[DELETE /api/documents] storage remove error:', { userId: user.id, error: serializeError(rmErr) });
      }
    }

    const { error: delErr } = await supabase
      .from('documents')
      .delete()
      .eq('id', id)
      .eq('user_id', user.id);

    if (delErr) {
      return buildErrorResponse('DELETE /api/documents', user.id, delErr);
    }

    return NextResponse.json({ success: true, id });
  } catch (err) {
    return buildErrorResponse('DELETE /api/documents', activeUserId, err, 500, 'Failed to delete document.');
  }
}
