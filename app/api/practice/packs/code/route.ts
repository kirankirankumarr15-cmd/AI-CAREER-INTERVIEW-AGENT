import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthenticatedUser } from '@/lib/auth/serverAuth';
import { checkRateLimit, rateLimitResponse } from '@/lib/rag/rateLimit';
import { evaluatePackCodingSubmission } from '@/lib/practice/packs/packEngineServer';

export const dynamic = 'force-dynamic';

const CodeExecSchema = z.object({
  attemptId: z.string().max(120).optional(),
  questionId: z.string().min(1).max(120),
  language: z.enum(['c', 'cpp', 'java', 'python']),
  code: z.string().min(1).max(30000),
  mode: z.enum(['run', 'submit']).default('run'),
});

export async function POST(req: NextRequest) {
  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return NextResponse.json({ error: 'Authentication required to execute code.' }, { status: 401 });
    }

    const rl = checkRateLimit(`pack-code:${user.id}`, 20, 60 * 1000);
    if (!rl.ok) return rateLimitResponse(rl.resetAt);

    const parsed = CodeExecSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid code execution payload.' }, { status: 400 });
    }

    const result = await evaluatePackCodingSubmission({
      attemptId: parsed.data.attemptId,
      userId: user.id,
      questionId: parsed.data.questionId,
      code: parsed.data.code,
      language: parsed.data.language,
      mode: parsed.data.mode,
    });

    return NextResponse.json({
      success: true,
      ...result,
    });
  } catch (err) {
    console.error('Pack code evaluation error:', err);
    return NextResponse.json({ passed: false, score: 0, output: 'Failed to evaluate submission.' }, { status: 500 });
  }
}
