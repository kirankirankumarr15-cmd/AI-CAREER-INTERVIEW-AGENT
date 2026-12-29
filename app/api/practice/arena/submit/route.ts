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

export const dynamic = 'force-dynamic';

const ArenaSubmitSchema = z.object({
  questionId: z.string().min(1).max(120),
  category: z.string().min(1).max(60).optional(),
  passed: z.boolean().default(true),
  score: z.number().min(0).max(100).optional(),
  language: z.string().max(30).optional(),
  code: z.string().max(25000).optional(),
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
    const score = parsed.data.score ?? (parsed.data.passed ? 100 : 40);

    nodeDb.syncUser({
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
    });

    // Update legacy practice_attempts for compatibility
    const progress = nodeDb.recordAttempt({
      userId: user.id,
      questionId: question.id,
      subjectId: effectiveCategory,
      isCorrect: parsed.data.passed,
      selectedAnswer: parsed.data.passed ? 'ARENA_SOLVED' : 'ARENA_ATTEMPTED',
      timeTakenSeconds: parsed.data.timeTakenSeconds || 0,
    });

    // Update user_question_progress & compute weighted skill score + study plan recommendations
    const arenaResult = recordArenaSubmission({
      userId: user.id,
      questionId: question.id,
      category: effectiveCategory,
      passed: parsed.data.passed,
      score,
      language: parsed.data.language,
      submittedCode: parsed.data.code,
    });

    const studyPlanState = getStudyPlanWithProgress(effectiveCategory, user.id);

    if (parsed.data.roadmapTaskId) {
      recordTaskExerciseProgress(user.id, parsed.data.roadmapTaskId, {
        exerciseId: question.id,
        score,
        passed: parsed.data.passed,
        attemptId: `${question.id}-${Date.now()}`,
        passingThreshold: 50,
      });
    }

    // Best-effort Supabase sync
    try {
      const supabase = await createClient();
      await supabase.from('user_question_progress').upsert(
        {
          user_id: user.id,
          question_id: question.id,
          status: parsed.data.passed ? 'solved' : 'attempted',
          score: Math.round(score),
          last_attempt_at: new Date().toISOString(),
        },
        { onConflict: 'user_id,question_id' }
      );
    } catch {}

    return NextResponse.json({
      success: true,
      progress,
      stats: arenaResult.stats,
      submissions: arenaResult.submissions,
      recommendedDayNumbers: studyPlanState.recommendedDayNumbers,
      weakSubtopics: studyPlanState.weakSubtopics,
    });
  } catch (err) {
    console.error('Error recording arena submission:', err);
    return NextResponse.json(
      { success: false, error: 'Failed to record submission.' },
      { status: 500 }
    );
  }
}
