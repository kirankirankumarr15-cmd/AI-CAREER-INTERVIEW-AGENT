import { NextResponse } from 'next/server';
import { requireAdminPermission } from '@/lib/admin/context';
import { getDiscoveryCapabilities, runAutomatedDiscovery } from '@/lib/research/discovery';
import { ingestKnowledgeDocument } from '@/lib/rag/knowledgeBase';
import { localKnowledgeStore } from '@/lib/rag/localStore';
import { generateQuestionsFromKnowledge } from '@/lib/rag/questionGenerator';

export const runtime = 'nodejs';
export const maxDuration = 120;

export async function GET() {
  const auth = await requireAdminPermission('knowledge.read');
  if (auth.response) return auth.response;

  return NextResponse.json({
    capabilities: getDiscoveryCapabilities(),
    stats: localKnowledgeStore.getStats(),
    sources: localKnowledgeStore.listSources(),
    jobs: localKnowledgeStore.listIngestionJobs(25),
  });
}

export async function POST(req: Request) {
  const auth = await requireAdminPermission('knowledge.manage');
  if (auth.response) return auth.response;

  const body = await req.json().catch(() => ({}));
  const group = typeof body.group === 'string' && body.group.trim() ? body.group.trim() : undefined;
  const limit = typeof body.limit === 'number' ? Math.max(1, Math.min(body.limit, 15)) : 6;
  const generateQA = body.generateQuestions !== false;

  const jobId = localKnowledgeStore.createIngestionJob({
    jobType: body.action === 'incremental_update' ? 'incremental_update' : 'discovery',
    triggeredBy: auth.context.userId,
  });

  const logs: string[] = [];
  let discovered = 0;
  let indexed = 0;
  let skipped = 0;
  let failed = 0;
  let questionsCreated = 0;

  try {
    const { capabilities, results } = await runAutomatedDiscovery({ group, limit });
    discovered = results.length;

    for (const item of results) {
      localKnowledgeStore.updateSourceStatus(item.sourceId, item.status);

      if (item.status !== 'indexed_ready' || !item.content) {
        if (item.status === 'failed') failed += 1;
        else skipped += 1;
        logs.push(`[${item.status.toUpperCase()}] ${item.sourceName} (${item.url}) — ${item.reason || 'Skipped'}`);
        continue;
      }

      try {
        const res = await ingestKnowledgeDocument({
          input: {
            title: item.title,
            category: item.category,
            topic: item.category,
            company: item.company,
            sourceUrl: item.url,
            sourceType: 'automated_discovery',
            lastVerifiedDate: item.discoveredAt,
            metadata: {
              sourceId: item.sourceId,
              sourceName: item.sourceName,
              license: item.license,
              verificationStatus: 'verified',
            },
          },
          content: item.content,
          uploadedBy: auth.context.userId,
        });

        if (res.duplicate) {
          skipped += 1;
          logs.push(`[DUPLICATE] ${item.title} (${item.url}) — unchanged content skipped`);
        } else {
          indexed += 1;
          logs.push(`[INDEXED] ${item.title} (${item.url}) — ${res.chunksIndexed} chunks`);

          if (generateQA && indexed <= 3) {
            const qa = await generateQuestionsFromKnowledge({
              topic: item.category,
              sourceText: item.content,
              sourceName: item.sourceName,
              sourceUrl: item.url,
              license: item.license,
              company: item.company,
              count: 3,
              includeCoding: ['Data Structures', 'Algorithms', 'Python', 'Java', 'C++', 'JavaScript', 'SQL'].includes(item.category),
            });
            if (qa.questions.length > 0) {
              localKnowledgeStore.saveGeneratedQuestions(res.document.id, qa.questions);
              questionsCreated += qa.questions.length;
              logs.push(`[Q&A] Generated ${qa.questions.length} validated questions from ${item.title}`);
            }
          }
        }
      } catch (ingErr) {
        failed += 1;
        logs.push(`[ERROR] ${item.title}: ${ingErr instanceof Error ? ingErr.message : 'Ingestion failed'}`);
      }
    }

    localKnowledgeStore.finishIngestionJob(jobId, {
      status: 'completed',
      discovered,
      indexed,
      skipped,
      failed,
      logs,
    });

    return NextResponse.json({
      ok: true,
      jobId,
      capabilities,
      summary: { discovered, indexed, skipped, failed, questionsCreated },
      logs,
      stats: localKnowledgeStore.getStats(),
    });
  } catch (err: any) {
    localKnowledgeStore.finishIngestionJob(jobId, {
      status: 'failed',
      discovered,
      indexed,
      skipped,
      failed: failed + 1,
      errorMessage: err?.message || 'Discovery failed',
      logs,
    });
    return NextResponse.json({ error: err?.message || 'Discovery failed', jobId }, { status: 500 });
  }
}
