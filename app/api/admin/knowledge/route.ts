import { NextResponse } from 'next/server';
import { requireAdminPermission } from '@/lib/admin/context';
import { deleteKnowledgeDocument, extractTextFromFile, ingestKnowledgeDocument, listKnowledgeDocuments, reprocessKnowledgeDocument, updateKnowledgeDocument } from '@/lib/rag/knowledgeBase';
import { checkRateLimit, rateLimitResponse } from '@/lib/rag/rateLimit';

export const runtime = 'nodejs';
export const maxDuration = 120;

const ALLOWED_EXT = ['.pdf', '.pptx', '.ppt', '.docx', '.doc', '.txt', '.md', '.csv', '.html', '.htm'];
const MAX_FILE_BYTES = 8 * 1024 * 1024;

function extOk(name: string) { const lower = name.toLowerCase(); return ALLOWED_EXT.some((e) => lower.endsWith(e)); }

export async function GET() {
  const auth = await requireAdminPermission('knowledge.read');
  if (auth.response) return auth.response;
  const rl = checkRateLimit(`knowledge:get:${auth.context.userId}`, 60, 60_000);
  if (!rl.ok) return rateLimitResponse(rl.resetAt);
  try {
    const docs = await listKnowledgeDocuments(200);
    const { localKnowledgeStore } = await import('@/lib/rag/localStore');
    const stats = localKnowledgeStore.getStats();
    return NextResponse.json({ documents: docs, stats });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to list knowledge documents' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const auth = await requireAdminPermission('knowledge.manage');
  if (auth.response) return auth.response;
  const rl = checkRateLimit(`knowledge:post:${auth.context.userId}`, 20, 60_000);
  if (!rl.ok) return rateLimitResponse(rl.resetAt);
  try {
    const contentType = req.headers.get('content-type') || '';
    if (contentType.includes('multipart/form-data')) {
      const form = await req.formData();
      const action = String(form.get('action') || 'upload');
      if (action === 'reprocess') {
        const id = String(form.get('id') || '');
        if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 });
        const result = await reprocessKnowledgeDocument(id, auth.context?.userId);
        return NextResponse.json({ ok: true, ...result });
      }
      const file = form.get('file') as File | null;
      const title = String(form.get('title') || file?.name || 'Untitled Document').trim();
      const category = String(form.get('category') || 'General').trim();
      const topic = String(form.get('topic') || '').trim() || undefined;
      const jobRole = String(form.get('jobRole') || '').trim() || undefined;
      const company = String(form.get('company') || '').trim() || undefined;
      const sourceUrl = String(form.get('sourceUrl') || '').trim() || undefined;
      const sourceType = String(form.get('sourceType') || 'upload').trim() || 'upload';
      const lastVerifiedDate = String(form.get('lastVerifiedDate') || '').trim() || undefined;
      const verificationStatus = String(form.get('verificationStatus') || '').trim() || undefined;
      if (!file) return NextResponse.json({ error: 'File is required' }, { status: 400 });
      if (!extOk(file.name)) return NextResponse.json({ error: `Unsupported file type. Allowed: ${ALLOWED_EXT.join(', ')}` }, { status: 400 });
      if (file.size > MAX_FILE_BYTES) return NextResponse.json({ error: 'File too large (max 8MB)' }, { status: 400 });
      const content = await extractTextFromFile(file, file.name);
      if (!content.trim()) return NextResponse.json({ error: 'No extractable text found in document' }, { status: 400 });
      const result = await ingestKnowledgeDocument({
        input: { title, category, topic, jobRole, company, sourceUrl, sourceType, fileName: file.name, fileType: file.name.split('.').pop()?.toLowerCase(), fileSizeBytes: file.size, lastVerifiedDate, metadata: { verificationStatus } },
        content, uploadedBy: auth.context?.userId,
      });
      return NextResponse.json({ ok: true, ...result });
    }

    const body = await req.json();
    if (body.action === 'reprocess') {
      if (!body.id) return NextResponse.json({ error: 'id is required' }, { status: 400 });
      const result = await reprocessKnowledgeDocument(String(body.id), auth.context?.userId);
      return NextResponse.json({ ok: true, ...result });
    }
    const title = String(body.title || '').trim();
    const content = String(body.content || '').trim();
    const category = String(body.category || 'General').trim();
    if (!title || !content) return NextResponse.json({ error: 'title and content are required' }, { status: 400 });
    const result = await ingestKnowledgeDocument({
      input: { title, category, topic: body.topic?.trim?.() || undefined, jobRole: body.jobRole?.trim?.() || undefined, company: body.company?.trim?.() || undefined, sourceUrl: body.sourceUrl?.trim?.() || undefined, sourceType: body.sourceType?.trim?.() || 'manual', lastVerifiedDate: body.lastVerifiedDate?.trim?.() || undefined, metadata: body.metadata || {} },
      content, uploadedBy: auth.context?.userId,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (err: any) {
    console.error('[AdminKnowledge] POST error:', err);
    return NextResponse.json({ error: err?.message || 'Failed to ingest knowledge document' }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  const auth = await requireAdminPermission('knowledge.manage');
  if (auth.response) return auth.response;
  const rl = checkRateLimit(`knowledge:patch:${auth.context.userId}`, 30, 60_000);
  if (!rl.ok) return rateLimitResponse(rl.resetAt);
  try {
    const body = await req.json();
    if (!body.id) return NextResponse.json({ error: 'id is required' }, { status: 400 });
    const result = await updateKnowledgeDocument(String(body.id), body);
    return NextResponse.json({ ok: true, ...result });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to update knowledge document' }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const auth = await requireAdminPermission('knowledge.manage');
  if (auth.response) return auth.response;
  const rl = checkRateLimit(`knowledge:delete:${auth.context.userId}`, 20, 60_000);
  if (!rl.ok) return rateLimitResponse(rl.resetAt);
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 });
    const result = await deleteKnowledgeDocument(id);
    return NextResponse.json({ ok: true, ...result });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to delete knowledge document' }, { status: 500 });
  }
}
