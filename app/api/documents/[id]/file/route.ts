import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import mammoth from 'mammoth';
import { resolveVaultUser } from '@/lib/vault/resolveUser';

const UuidSchema = z.string().uuid();
export const dynamic = 'force-dynamic';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { supabase, storage, user } = await resolveVaultUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthenticated. Please sign in.' }, { status: 401 });
    }

    const { id: rawId } = await context.params;
    const idParsed = UuidSchema.safeParse(rawId);
    if (!idParsed.success) {
      return NextResponse.json({ error: 'Invalid document id.' }, { status: 400 });
    }

    const { data: doc, error } = await supabase
      .from('documents')
      .select('id, user_id, name, type, file_path, mime_type, size_bytes')
      .eq('id', idParsed.data)
      .eq('user_id', user.id)
      .maybeSingle();

    if (error || !doc) {
      return NextResponse.json({ error: 'Document not found.' }, { status: 404 });
    }

    const mode = req.nextUrl.searchParams.get('mode') || 'preview';

    if (mode === 'signed') {
      const { data: signed, error: signErr } = await storage.storage
        .from('documents')
        .createSignedUrl(doc.file_path, 60);

      if (signErr || !signed?.signedUrl) {
        return NextResponse.json({ error: 'Could not generate fresh access URL.' }, { status: 500 });
      }
      return NextResponse.json(
        { signedUrl: signed.signedUrl, name: doc.name, mime_type: doc.mime_type },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const { data: fileBlob, error: dlErr } = await storage.storage
      .from('documents')
      .download(doc.file_path);

    if (dlErr || !fileBlob) {
      return NextResponse.json({ error: 'File could not be retrieved from storage.' }, { status: 404 });
    }

    const arrayBuffer = await fileBlob.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    if (mode === 'docx-html') {
      const lowerName = (doc.name || '').toLowerCase();
      if (lowerName.endsWith('.docx') || doc.mime_type.includes('wordprocessingml')) {
        const result = await mammoth.convertToHtml({ buffer });
        return NextResponse.json(
          { html: result.value, name: doc.name },
          { headers: { 'Cache-Control': 'no-store' } }
        );
      }
      if (lowerName.endsWith('.txt') || doc.mime_type.startsWith('text/')) {
        return NextResponse.json(
          { text: buffer.toString('utf-8'), name: doc.name },
          { headers: { 'Cache-Control': 'no-store' } }
        );
      }
      return NextResponse.json({ error: 'Unsupported text conversion' }, { status: 400 });
    }

    const safeFileName = (doc.name || 'document').replace(/["\r\n]/g, '_');
    const disposition = mode === 'download' ? 'attachment' : 'inline';

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': doc.mime_type || 'application/octet-stream',
        'Content-Disposition': `${disposition}; filename="${safeFileName}"`,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-store, no-cache, must-revalidate',
      },
    });
  } catch (err) {
    console.error('[/api/documents/[id]/file] GET error:', err);
    return NextResponse.json({ error: 'Failed to load file.' }, { status: 500 });
  }
}
