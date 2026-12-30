import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthenticatedUser } from '@/lib/auth/serverAuth';
import { checkRateLimit, rateLimitResponse } from '@/lib/rag/rateLimit';
import { executeCodeSubmission, type SandboxTestCase } from '@/lib/sandbox/judge0';
import { getArenaQuestionById } from '@/lib/practice/practiceStoreServer';

const EvaluateCodeSchema = z.object({
  questionId: z.string().max(120).optional(),
  code: z.string().max(30000),
  language: z.string().min(1).max(30),
  title: z.string().max(300).optional(),
  description: z.string().max(8000).optional(),
  stdin: z.string().max(4000).optional(),
  includeHidden: z.boolean().optional().default(false),
  examples: z
    .array(
      z.object({
        input: z.string().optional(),
        output: z.string().optional(),
        expectedOutput: z.string().optional(),
      })
    )
    .optional(),
});

export async function POST(req: Request) {
  try {
    const user = await getAuthenticatedUser();
    const rlKey = user ? `code-eval:${user.id}` : 'code-eval:anon';
    const rl = checkRateLimit(rlKey, 25, 60 * 1000);
    if (!rl.ok) return rateLimitResponse(rl.resetAt);

    const parsed = EvaluateCodeSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json(
        { passed: false, score: 0, output: 'Invalid code evaluation request.' },
        { status: 400 }
      );
    }

    const { questionId, code, language, title, description, stdin, examples, includeHidden } = parsed.data;

    let testCases: SandboxTestCase[] = [];
    let resolvedTitle = title;
    let resolvedDescription = description;

    // Authoritative test cases loaded on server when questionId is known (keeps hidden cases private)
    if (questionId) {
      const q = getArenaQuestionById(questionId);
      if (q) {
        resolvedTitle = resolvedTitle || q.title;
        resolvedDescription = resolvedDescription || q.description;
        if (Array.isArray(q.testCases) && q.testCases.length > 0) {
          testCases = q.testCases
            .filter((tc) => includeHidden || !tc.isHidden)
            .map((tc) => ({
              id: tc.id,
              input: tc.input || '',
              expectedOutput: tc.expectedOutput || '',
              isHidden: Boolean(tc.isHidden),
            }));
        } else if (Array.isArray(q.examples) && q.examples.length > 0) {
          testCases = q.examples.map((ex, i) => ({
            id: `ex-${i + 1}`,
            input: ex.input || '',
            expectedOutput: ex.output || '',
            isHidden: false,
          }));
        }
      }
    }

    if (testCases.length === 0 && Array.isArray(examples) && examples.length > 0) {
      testCases = examples.map((ex, i) => ({
        id: `sample-${i + 1}`,
        input: ex.input || '',
        expectedOutput: ex.expectedOutput || ex.output || '',
        isHidden: false,
      }));
    }

    const result = await executeCodeSubmission({
      code,
      language,
      title: resolvedTitle,
      description: resolvedDescription,
      testCases,
      stdin,
      includeAiAnalysis: true,
    });

    if (result.infrastructureError && result.engine === 'unavailable') {
      return NextResponse.json(result, { status: 503 });
    }

    return NextResponse.json(result);
  } catch (error) {
    console.error('Code Evaluation API Error:', error);
    return NextResponse.json(
      { passed: false, score: 0, output: 'Internal Server Error during execution.' },
      { status: 500 }
    );
  }
}
