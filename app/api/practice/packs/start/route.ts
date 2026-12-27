import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthenticatedUser } from '@/lib/auth/serverAuth';
import { checkRateLimit, rateLimitResponse } from '@/lib/rag/rateLimit';
import { startOrResumePackAttempt } from '@/lib/practice/packs/packEngineServer';

export const dynamic = 'force-dynamic';

const StartPackSchema = z.object({
  packSlug: z.enum(['tcs-nqt', 'core-cs', 'aptitude-sprint']),
  blueprintSlug: z.string().max(80).optional(),
  mode: z.string().max(60).optional(),
  setLabel: z.string().max(20).optional(),
  forceNew: z.boolean().optional(),
  topicFilter: z.string().max(80).optional(),
  questionCount: z.number().int().min(5).max(80).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return NextResponse.json({ error: 'Please sign in to start a timed pack test.' }, { status: 401 });
    }

    const rl = checkRateLimit(`pack-start:${user.id}`, 15, 60 * 1000);
    if (!rl.ok) return rateLimitResponse(rl.resetAt);

    const parsed = StartPackSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid pack start parameters.' }, { status: 400 });
    }

    const result = startOrResumePackAttempt({
      userId: user.id,
      ...parsed.data,
    });

    if (result.expiredAutoSubmitted && 'evaluation' in result) {
      return NextResponse.json({
        success: true,
        expiredAutoSubmitted: true,
        evaluation: result.evaluation,
      });
    }

    return NextResponse.json({
      success: true,
      expiredAutoSubmitted: false,
      session: result,
    });
  } catch (err) {
    console.error('Pack start error:', err);
    return NextResponse.json({ error: 'Failed to start pack session.' }, { status: 500 });
  }
}
