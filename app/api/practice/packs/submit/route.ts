import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthenticatedUser } from '@/lib/auth/serverAuth';
import { checkRateLimit, rateLimitResponse } from '@/lib/rag/rateLimit';
import { finalizePackAttempt } from '@/lib/practice/packs/packEngineServer';

export const dynamic = 'force-dynamic';

const SubmitPackSchema = z.object({
  attemptId: z.string().min(1).max(120),
  isAutoSubmit: z.boolean().default(false),
});

export async function POST(req: NextRequest) {
  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }

    const rl = checkRateLimit(`pack-submit:${user.id}`, 12, 60 * 1000);
    if (!rl.ok) return rateLimitResponse(rl.resetAt);

    const parsed = SubmitPackSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid submit payload.' }, { status: 400 });
    }

    const evaluation = finalizePackAttempt(
      parsed.data.attemptId,
      user.id,
      parsed.data.isAutoSubmit ? 'auto_deadline' : 'manual'
    );

    if (!evaluation) {
      return NextResponse.json({ error: 'Test attempt not found.' }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      evaluation,
    });
  } catch (err) {
    console.error('Pack submit error:', err);
    return NextResponse.json({ error: 'Failed to submit assessment.' }, { status: 500 });
  }
}
