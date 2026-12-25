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



export async function GET() {
  try {
    const { supabase, storage, user } = await resolveVaultUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthenticated. Please sign in.' }, { status: 401 });
    }

    const { data, error } = await supabase
      .from('documents')
      .select('id, user_id, name, type, file_path, mime_type, size_bytes, is_primary, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('[/api/documents] GET query error:', error.message);
      return NextResponse.json(
        { error: 'Could not load documents from database. Please retry.' },
        { status: 500 }
      );
    }

    const docs = await Promise.all(
      (data || []).map(async (doc: Record<string, any>) => {
        let signedUrl: string | null = null;
        if (doc.file_path) {
          const { data: signed } = await storage.storage
            .from('documents')
            .createSignedUrl(doc.file_path, 60);
          signedUrl = signed?.signedUrl ?? null;
        }
        return {
          ...doc,
          updated_at: doc.updated_at || doc.created_at,
          signedUrl,
        };
      })
    );

    return NextResponse.json({ documents: docs });
  } catch (err) {
    console.error('[/api/documents] GET error:', err);
    return NextResponse.json({ error: 'Failed to load documents.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { supabase, storage, user } = await resolveVaultUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthenticated. Please sign in.' }, { status: 401 });
    }

    const formData = await req.formData();
    const file = formData.get('file');
    const rawCategory = String(formData.get('type') || 'resume').toLowerCase();
    const normalizedCategory = VALID_CATEGORIES.has(rawCategory) ? rawCategory : 'other';
    // Keep DB column `type` compatible with existing CHECK constraints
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
      return NextResponse.json(
        { error: 'File exceeds the 5 MB limit.' },
        { status: 400 }
      );
    }

    const safeName = sanitizeFilename((file as File).name || originalName);
    const filePath = `${user.id}/${crypto.randomUUID()}-${safeName}`;
    const buffer = Buffer.from(await file.arrayBuffer());
    const mimeType = file.type || 'application/octet-stream';

    // Handle replacing an existing document cleanly
    if (replaceId) {
      const idCheck = UuidSchema.safeParse(replaceId);
      if (!idCheck.success) {
        return NextResponse.json({ error: 'Invalid replace document id.' }, { status: 400 });
      }
      const { data: existing, error: fetchErr } = await supabase
        .from('documents')
        .select('id, file_path')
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

      if (existing.file_path) {
        await storage.storage.from('documents').remove([existing.file_path]);
      }

      const { data: signed } = await storage.storage.from('documents').createSignedUrl(filePath, 60);
      return NextResponse.json({
        document: { ...updated, updated_at: new Date().toISOString(), signedUrl: signed?.signedUrl ?? null },
      });
    }

    const { error: uploadErr } = await storage.storage
      .from('documents')
      .upload(filePath, buffer, {
        contentType: mimeType,
        upsert: false,
      });

    if (uploadErr) {
      console.error('[/api/documents] Storage upload error:', uploadErr.message);
      const msg =
        process.env.NODE_ENV === 'development'
          ? `Storage upload failed: ${uploadErr.message}`
          : 'Could not upload file to secure storage. Please try again.';
      return NextResponse.json({ error: msg }, { status: 500 });
    }

    const { data: inserted, error: dbErr } = await supabase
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

    if (dbErr) {
      await storage.storage.from('documents').remove([filePath]);
      const msg =
        process.env.NODE_ENV === 'development'
          ? `Database insert failed: ${dbErr.message}`
          : 'Could not save document record. Please try again.';
      return NextResponse.json({ error: msg }, { status: 500 });
    }

    const { data: signed } = await storage.storage
      .from('documents')
      .createSignedUrl(filePath, 60);

    return NextResponse.json(
      {
        document: {
          ...inserted,
          updated_at: inserted.created_at,
          signedUrl: signed?.signedUrl ?? null,
        },
      },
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
      return NextResponse.json({ error: 'Unauthenticated. Please sign in.' }, { status: 401 });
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

    let signedUrl: string | null = null;
    if (data?.file_path) {
      const { data: signed } = await storage.storage
        .from('documents')
        .createSignedUrl(data.file_path, 60);
      signedUrl = signed?.signedUrl ?? null;
    }

    return NextResponse.json({ document: { ...data, signedUrl } });
  } catch (err) {
    console.error('[/api/documents] PATCH error:', err);
    return NextResponse.json({ error: 'Failed to update document.' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { supabase, storage, user } = await resolveVaultUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthenticated. Please sign in.' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const idParsed = UuidSchema.safeParse(searchParams.get('id'));
    if (!idParsed.success) {
      return NextResponse.json({ error: 'Invalid document id. Expected a valid UUID.' }, { status: 400 });
    }
    const id = idParsed.data;

    const { data: existing } = await supabase
      .from('documents')
      .select('file_path')
      .eq('id', id)
      .eq('user_id', user.id)
      .maybeSingle();

    if (existing?.file_path) {
      await storage.storage.from('documents').remove([existing.file_path]);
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
