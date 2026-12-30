import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthenticatedUser } from '@/lib/auth/serverAuth';
import { createClient } from '@/utils/supabase/server';
import { nodeDb } from '@/lib/db/nodeDb';
import {
  getArenaQuestionById,
  getStudyPlanWithProgress,
  recordArenaSubmission,
} from '@/lib/practice/practiceStoreServer';
import { recordTaskExerciseProgress } from '@/lib/roadmap/dynamic-roadmap';
import { executeCodeSubmission, type SandboxTestCase } from '@/lib/sandbox/judge0';

export const dynamic = 'force-dynamic';

const ArenaSubmitSchema = z.object({
  questionId: z.string().min(1).max(120),
  category: z.string().min(1).max(60).optional(),
  language: z.string().max(30).optional(),
  code: z.string().max(25000).optional(),
  selectedOption: z.string().max(40).optional(),
  timeTakenSeconds: z.number().min(0).max(86400).optional(),
  roadmapTaskId: z.string().max(150).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: 'Please sign in to save your submission.' },
        { status: 401 }
      );
    }

    const parsed = ArenaSubmitSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: 'Invalid submission request.' },
        { status: 400 }
      );
    }

    const question = getArenaQuestionById(parsed.data.questionId);
    if (!question) {
      return NextResponse.json(
        { success: false, error: 'Practice question not found or inactive.' },
        { status: 404 }
      );
    }

    const effectiveCategory = parsed.data.category || question.category;
    let verifiedPassed = false;
    let verifiedScore = 0;
    let evaluationOutput = '';
    let evaluationEngine = 'server-verifier';
    let executionDetails: Record<string, unknown> | undefined;

    // Never trust client-supplied passed/score — compute server-authoritatively!
    if (question.type === 'mcq' && question.correctAnswer) {
      const sel = (parsed.data.selectedOption || '').trim().toUpperCase();
      verifiedPassed = sel.length > 0 && sel === question.correctAnswer.trim().toUpperCase();
      verifiedScore = verifiedPassed ? 100 : 0;
      evaluationOutput = verifiedPassed
        ? 'Correct option verified.'
        : 'Incorrect option selected.';
    } else if (question.type === 'coding' || (parsed.data.code && parsed.data.code.trim().length > 0 && question.type !== 'conceptual' && question.type !== 'design')) {
      const testCases: SandboxTestCase[] = Array.isArray(question.testCases) && question.testCases.length > 0
        ? question.testCases.map((tc) => ({
            id: tc.id,
            input: tc.input || '',
            expectedOutput: tc.expectedOutput || '',
            isHidden: Boolean(tc.isHidden),
          }))
        : (question.examples || []).map((ex, i) => ({
            id: `ex-${i + 1}`,
            input: ex.input || '',
            expectedOutput: ex.output || '',
            isHidden: false,
          }));

      const exec = await executeCodeSubmission({
        code: parsed.data.code || '',
        language: parsed.data.language || 'javascript',
        title: question.title,
        description: question.description,
        testCases,
        includeAiAnalysis: true,
      });

      if (exec.infrastructureError && exec.engine === 'unavailable') {
        return NextResponse.json(
          {
            success: false,
            error: exec.output || 'Evaluation service unavailable. Code preserved — please retry.',
            evaluation: exec,
          },
          { status: 503 }
        );
      }

      verifiedPassed = exec.passed;
      verifiedScore = exec.score;
      evaluationOutput = exec.output;
      evaluationEngine = exec.engine;
      executionDetails = {
        passedTests: exec.passedTests,
        totalTests: exec.totalTests,
        statusDescription: exec.statusDescription,
        executionTimeMs: exec.executionTimeMs,
        memoryKb: exec.memoryKb,
        compileError: exec.compileError,
        runtimeError: exec.runtimeError,
        testResults: exec.testResults,
        aiAnalysis: exec.aiAnalysis,
      };
    } else {
      // Conceptual / system design written response: require genuine written notes before marking solved
      const textLen = (parsed.data.code || '').replace(/\/\/.*$/gm, '').replace(/#.*$/gm, '').trim().length;
      verifiedPassed = textLen >= 30;
      verifiedScore = verifiedPassed ? 100 : 0;
      evaluationOutput = verifiedPassed
        ? 'Concept/design notes verified and recorded.'
        : 'Write at least 30 characters explaining your approach before submitting.';
    }

    nodeDb.syncUser({
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
    });

    const progress = nodeDb.recordAttempt({
      userId: user.id,
      questionId: question.id,
      subjectId: effectiveCategory,
      isCorrect: verifiedPassed,
      selectedAnswer: verifiedPassed ? 'ARENA_SOLVED' : 'ARENA_ATTEMPTED',
      timeTakenSeconds: parsed.data.timeTakenSeconds || 0,
    });

    const arenaResult = recordArenaSubmission({
      userId: user.id,
      questionId: question.id,
      category: effectiveCategory,
      passed: verifiedPassed,
      score: verifiedScore,
      language: parsed.data.language,
      submittedCode: parsed.data.code,
    });

    const studyPlanState = getStudyPlanWithProgress(effectiveCategory, user.id);

    if (parsed.data.roadmapTaskId && verifiedPassed) {
      recordTaskExerciseProgress(user.id, parsed.data.roadmapTaskId, {
        exerciseId: question.id,
        score: verifiedScore,
        passed: verifiedPassed,
        attemptId: `${question.id}-${Date.now()}`,
        passingThreshold: 70,
      });
    }

    // Best-effort Supabase sync
    try {
      const supabase = await createClient();
      void Promise.resolve(
        supabase.from('user_question_progress').upsert(
          {
            user_id: user.id,
            question_id: question.id,
            status: verifiedPassed ? 'solved' : 'attempted',
            score: Math.round(verifiedScore),
            last_attempt_at: new Date().toISOString(),
          },
          { onConflict: 'user_id,question_id' }
        )
      ).catch(() => {});
    } catch {}

    return NextResponse.json({
      success: true,
      passed: verifiedPassed,
      score: verifiedScore,
      engine: evaluationEngine,
      output: evaluationOutput,
      execution: executionDetails,
      progress,
      stats: arenaResult.stats,
      submissions: arenaResult.submissions,
      recommendedDayNumbers: studyPlanState.recommendedDayNumbers,
      weakSubtopics: studyPlanState.weakSubtopics,
    });
  } catch (err) {
    console.error('Error recording arena submission:', err);
    return NextResponse.json(
      { success: false, error: 'Failed to verify and record submission.' },
      { status: 500 }
    );
  }
}
