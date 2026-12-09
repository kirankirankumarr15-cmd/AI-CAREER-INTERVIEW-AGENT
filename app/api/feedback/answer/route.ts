import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthenticatedUser } from '@/lib/auth/serverAuth';
import { learningStore } from '@/lib/ai/learningStore';

const FeedbackSchema = z.object({
  sessionId: z.string().optional(),
  questionText: z.string().min(3).max(4000),
  aiAnswer: z.string().min(2).max(8000),
  feedbackType: z.enum(['helpful', 'not_helpful', 'incorrect', 'incomplete', 'needs_simpler', 'needs_example']),
  correctedAnswer: z.string().max(4000).optional(),
  subject: z.string().max(120).optional(),
  topic: z.string().max(120).optional(),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = FeedbackSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid feedback payload', details: parsed.error.flatten() }, { status: 400 });
    }

    const authUser = await getAuthenticatedUser();
    const userId = authUser?.id || 'student-demo';

    const result = learningStore.submitFeedback({
      userId,
      ...parsed.data,
    });

    return NextResponse.json({
      ok: true,
      ...result,
      note:
        result.verificationStatus === 'pending_review'
          ? 'Feedback recorded and queued for administrator verification before entering the trusted knowledge base.'
          : result.verificationStatus === 'rejected'
          ? 'Correction was too brief to verify and was rejected.'
          : 'Helpful feedback recorded.',
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to record feedback' }, { status: 500 });
  }
}
