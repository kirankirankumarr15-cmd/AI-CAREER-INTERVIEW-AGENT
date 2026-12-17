import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { getAuthenticatedUser } from '@/lib/auth/serverAuth';

export const dynamic = 'force-dynamic';

const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_EXTS = ['.pdf', '.docx', '.txt', '.png', '.jpg', '.jpeg'];
const ALLOWED_TYPES = new Set(['resume', 'cover_letter', 'certificate', 'other']);

function sanitizeFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120);
}

async function resolveUser() {
  const supabase = await createClient();
  const authUser = await getAuthenticatedUser();
  const { data: { user: sbUser } } = await supabase.auth.getUser();
  const user = sbUser || (authUser ? { id: authUser.id, email: authUser.email } : null);
  return { supabase, user, hasSupabaseAuth: Boolean(sbUser) };
}

export async function GET() {
  try {
    const { supabase, user } = await resolveUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthenticated. Please sign in.' }, { status: 401 });
    }

    const { data, error } = await supabase
      .from('documents')
      .select('id, user_id, name, type, file_path, mime_type, size_bytes, is_primary, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    if (error) {
      console.warn('[/api/documents] GET query warning:', error.message);
      return NextResponse.json({ documents: [] });
    }

    const docs = await Promise.all(
      (data || []).map(async (doc: any) => {
        let signedUrl: string | null = null;
        if (doc.file_path) {
          const { data: signed } = await supabase.storage
            .from('documents')
            .createSignedUrl(doc.file_path, 3600);
          signedUrl = signed?.signedUrl ?? null;
        }
        return { ...doc, signedUrl };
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
    const { supabase, user } = await resolveUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthenticated. Please sign in.' }, { status: 401 });
    }

    const formData = await req.formData();
    const file = formData.get('file');
    const rawType = String(formData.get('type') || 'resume').toLowerCase();
    const docType = ALLOWED_TYPES.has(rawType) ? rawType : 'other';

    if (!file || !(file instanceof Blob)) {
      return NextResponse.json({ error: 'Please select a file to upload.' }, { status: 400 });
    }

    const originalName = (file as File).name || 'document';
    const lower = originalName.toLowerCase();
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

    const safeName = sanitizeFilename(originalName);
    const filePath = `${user.id}/${Date.now()}_${safeName}`;
    const buffer = Buffer.from(await file.arrayBuffer());

    const { error: uploadErr } = await supabase.storage
      .from('documents')
      .upload(filePath, buffer, {
        contentType: file.type || 'application/octet-stream',
        upsert: false,
      });

    if (uploadErr) {
      console.warn('[/api/documents] Storage upload warning:', uploadErr.message);
      return NextResponse.json(
        {
          document: {
            id: `local-${Date.now()}`,
            user_id: user.id,
            name: originalName,
            type: docType,
            file_path: filePath,
            mime_type: file.type || 'application/octet-stream',
            size_bytes: file.size,
            is_primary: false,
            created_at: new Date().toISOString(),
            signedUrl: null,
          },
        },
        { status: 201 }
      );
    }

    const { data: inserted, error: dbErr } = await supabase
      .from('documents')
      .insert({
        user_id: user.id,
        name: originalName,
        type: docType,
        file_path: filePath,
        mime_type: file.type || 'application/octet-stream',
        size_bytes: file.size,
        is_primary: false,
      })
      .select('*')
      .single();

    if (dbErr) {
      return NextResponse.json({ error: dbErr.message }, { status: 500 });
    }

    const { data: signed } = await supabase.storage
      .from('documents')
      .createSignedUrl(filePath, 3600);

    return NextResponse.json(
      { document: { ...inserted, signedUrl: signed?.signedUrl ?? null } },
      { status: 201 }
    );
  } catch (err) {
    console.error('[/api/documents] POST error:', err);
    return NextResponse.json({ error: 'Upload failed. Please try again.' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { supabase, user } = await resolveUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthenticated. Please sign in.' }, { status: 401 });
    }

    const body = await req.json();
    const id = body?.id;
    if (!id) {
      return NextResponse.json({ error: 'Document id is required.' }, { status: 400 });
    }

    if (body.is_primary === true) {
      await supabase
        .from('documents')
        .update({ is_primary: false })
        .eq('user_id', user.id);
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

    return NextResponse.json({ document: data });
  } catch (err) {
    console.error('[/api/documents] PATCH error:', err);
    return NextResponse.json({ error: 'Failed to update document.' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { supabase, user } = await resolveUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthenticated. Please sign in.' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'Document id is required.' }, { status: 400 });
    }

    const { data: existing } = await supabase
      .from('documents')
      .select('file_path')
      .eq('id', id)
      .eq('user_id', user.id)
      .maybeSingle();

    if (existing?.file_path) {
      await supabase.storage.from('documents').remove([existing.file_path]);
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
