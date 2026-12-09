import { NextResponse } from 'next/server';
import { requireAdminPermission } from '@/lib/admin/context';
import { localKnowledgeStore } from '@/lib/rag/localStore';
import { generateQuestionsFromKnowledge } from '@/lib/rag/questionGenerator';

export const runtime = 'nodejs';
export const maxDuration = 120;

export async function GET(req: Request) {
  const auth = await requireAdminPermission('knowledge.read');
  if (auth.response) return auth.response;

  const { searchParams } = new URL(req.url);
  const topic = searchParams.get('topic') || undefined;
  const company = searchParams.get('company') || undefined;

  const questions = localKnowledgeStore.listGeneratedQuestions({ topic, company, limit: 100 });
  return NextResponse.json({ questions });
}

export async function POST(req: Request) {
  const auth = await requireAdminPermission('knowledge.manage');
  if (auth.response) return auth.response;

  try {
    const body = await req.json();
    const documentId = typeof body.documentId === 'string' ? body.documentId : null;
    let topic = String(body.topic || '').trim();
    let sourceText = String(body.sourceText || '').trim();
    let sourceName = String(body.sourceName || 'PRISM Knowledge Document').trim();
    let sourceUrl = typeof body.sourceUrl === 'string' ? body.sourceUrl : undefined;
    let license = typeof body.license === 'string' ? body.license : 'Public Educational Source';
    let company = typeof body.company === 'string' ? body.company : undefined;
    const jobRole = typeof body.jobRole === 'string' ? body.jobRole : undefined;

    if (documentId) {
      const found = localKnowledgeStore.getDocumentWithChunks(documentId);
      if (!found) return NextResponse.json({ error: 'Document not found' }, { status: 404 });
      topic = topic || found.doc.category || 'Technical';
      sourceText = found.chunks.map((c: any) => c.content).join('\n\n');
      sourceName = found.doc.title;
      sourceUrl = found.doc.source_url || undefined;
      company = company || found.doc.company || undefined;
      license = found.doc.metadata?.license || license;
    }

    if (!topic || !sourceText) {
      return NextResponse.json({ error: 'documentId or (topic + sourceText) is required' }, { status: 400 });
    }

    const { questions, rejectedCount } = await generateQuestionsFromKnowledge({
      topic,
      sourceText,
      sourceName,
      sourceUrl,
      license,
      jobRole,
      company,
      count: typeof body.count === 'number' ? body.count : 4,
      includeCoding: Boolean(body.includeCoding),
    });

    const ids = questions.length > 0 ? localKnowledgeStore.saveGeneratedQuestions(documentId, questions) : [];
    return NextResponse.json({
      ok: true,
      createdCount: ids.length,
      rejectedCount,
      questions,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to generate questions' }, { status: 500 });
  }
}
