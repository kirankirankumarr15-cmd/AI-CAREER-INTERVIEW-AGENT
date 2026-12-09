import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdminPermission } from '@/lib/admin/context';
import { learningStore } from '@/lib/ai/learningStore';
import { ingestKnowledgeDocument } from '@/lib/rag/knowledgeBase';

const ReviewSchema = z.object({
  feedbackId: z.string().min(1),
  decision: z.enum(['approved', 'rejected']),
  expectedAnswerOverride: z.string().optional(),
  difficulty: z.enum(['Beginner', 'Intermediate', 'Advanced']).optional(),
  promoteToKnowledgeBase: z.boolean().optional().default(true),
});

export async function GET() {
  const auth = await requireAdminPermission('knowledge.read');
  if (auth.response) return auth.response;

  try {
    const metrics = learningStore.getEvaluationMetrics();
    return NextResponse.json({ metrics });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to load learning metrics' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const auth = await requireAdminPermission('knowledge.manage');
  if (auth.response) return auth.response;

  try {
    const body = await req.json();
    const parsed = ReviewSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid review payload' }, { status: 400 });
    }

    const result = learningStore.reviewFeedback({
      feedbackId: parsed.data.feedbackId,
      decision: parsed.data.decision,
      reviewerId: auth.context.userId,
      expectedAnswerOverride: parsed.data.expectedAnswerOverride,
      difficulty: parsed.data.difficulty,
    });

    if (parsed.data.decision === 'approved' && parsed.data.promoteToKnowledgeBase && parsed.data.expectedAnswerOverride) {
      try {
        await ingestKnowledgeDocument({
          input: {
            title: `Verified Correction (${parsed.data.feedbackId.slice(0, 8)})`,
            category: 'General',
            sourceType: 'verified_correction',
            metadata: { verificationStatus: 'verified', feedbackId: parsed.data.feedbackId },
          },
          content: parsed.data.expectedAnswerOverride,
          uploadedBy: auth.context.userId,
        });
      } catch (err) {
        console.warn('[AdminLearning] Knowledge promotion warning:', err);
      }
    }

    return NextResponse.json({ ok: true, ...result });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to review feedback' }, { status: 500 });
  }
}
