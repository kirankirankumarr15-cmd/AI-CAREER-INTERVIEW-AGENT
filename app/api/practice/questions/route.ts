import { NextRequest, NextResponse } from 'next/server';
import { nodeDb } from '@/lib/db/nodeDb';
import { getAuthenticatedUser } from '@/lib/auth/serverAuth';
import {
  getArenaQuestionById,
  getArenaQuestionsForCategory,
  getLiveCategoryCounts,
  getUserSolvedCountsByCategory,
} from '@/lib/practice/practiceStoreServer';

export const dynamic = 'force-dynamic';

function sanitizeForStudent<T extends { testCases?: Array<{ isHidden?: boolean }>; referenceSolution?: string }>(q: T): T {
  const { referenceSolution: _omit, ...rest } = q;
  return {
    ...rest,
    testCases: Array.isArray(q.testCases) ? q.testCases.filter((tc) => !tc.isHidden) : [],
  } as T;
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const countsOnly = searchParams.get('counts') === '1';
    if (countsOnly) {
      const user = await getAuthenticatedUser();
      return NextResponse.json({
        success: true,
        counts: getLiveCategoryCounts(),
        solvedCounts: user ? getUserSolvedCountsByCategory(user.id) : {},
      });
    }

    const questionId = searchParams.get('id');
    if (questionId) {
      const q = getArenaQuestionById(questionId);
      if (!q) {
        return NextResponse.json({ success: false, error: 'Question not found.' }, { status: 404 });
      }
      return NextResponse.json({ success: true, question: sanitizeForStudent(q) });
    }

    const category = searchParams.get('category');
    if (category) {
      const arenaQuestions = getArenaQuestionsForCategory(category).map(sanitizeForStudent);
      return NextResponse.json({
        success: true,
        questions: arenaQuestions,
        total: arenaQuestions.length,
      });
    }

    const subjectId = searchParams.get('subject') || undefined;
    const topic = searchParams.get('topic') || undefined;
    const difficulty = searchParams.get('difficulty') || undefined;

    // stripAnswers = true ensures client never receives the correct answer before submission
    const questions = nodeDb.getQuestions(subjectId, topic, difficulty, true);

    return NextResponse.json({
      success: true,
      questions,
      total: questions.length,
    });
  } catch (error) {
    console.error('Error fetching practice questions:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch questions' },
      { status: 500 }
    );
  }
}
