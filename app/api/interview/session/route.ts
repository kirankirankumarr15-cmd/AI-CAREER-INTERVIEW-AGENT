import { NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/auth/serverAuth';
import { createClient } from '@/utils/supabase/server';
import { practiceDb } from '@/lib/db/nodeDb';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const sessionId = searchParams.get('sessionId');
    if (!sessionId) {
      return NextResponse.json({ error: 'sessionId is required' }, { status: 400 });
    }

    const authUser = await getAuthenticatedUser();
    const session = practiceDb.getInterviewSession(sessionId);
    if (!session) {
      return NextResponse.json({ error: 'Session not found' }, { status: 404 });
    }

    if (authUser?.id && session.userId && session.userId !== authUser.id && session.userId !== 'student-demo') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const turns = practiceDb.getInterviewTurns(sessionId);
    const messages = practiceDb.getInterviewMessages(sessionId);

    const answeredTurns = turns.filter((t: any) => t.studentAnswer);
    const lastAiTurn = [...turns].reverse().find((t: any) => t.questionText);
    const now = Date.now();
    const deadlineMs = session.deadlineAt ? new Date(session.deadlineAt).getTime() : null;
    const secondsRemaining = deadlineMs ? Math.max(0, Math.floor((deadlineMs - now) / 1000)) : null;

    return NextResponse.json({
      session: {
        id: session.id,
        userId: session.userId,
        targetRole: session.targetRole,
        interviewType: session.interviewType,
        difficulty: session.difficulty,
        mode: session.mode,
        companyName: session.companyName,
        status: session.status,
        dialogState: session.dialogState,
        currentQuestionNumber: session.currentQuestionNumber,
        currentQuestion: session.currentQuestion,
        questionsAsked: session.questionsAsked || [],
        topicsCovered: session.topicsCovered || [],
        lastEvaluation: session.lastEvaluation,
        durationSeconds: session.durationSeconds,
        startedAt: session.startedAt,
        deadlineAt: session.deadlineAt,
        completedAt: session.completedAt,
        difficultyPolicy: session.difficultyPolicy || 'ADAPTIVE',
        initialDifficulty: session.initialDifficulty || session.difficulty,
      },
      turns,
      messages,
      resume: {
        canResume: session.status !== 'Completed' && (secondsRemaining === null || secondsRemaining > 0),
        turnIndex: answeredTurns.length,
        lastQuestion: lastAiTurn?.questionText || session.currentQuestion || '',
        lastQuestionCategory: lastAiTurn?.category || 'Introduction',
        secondsRemaining,
      },
    });
  } catch (err) {
    console.error('[InterviewSession] GET error:', err);
    return NextResponse.json({ error: 'Failed to load interview session' }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const sessionId = searchParams.get('sessionId');
    if (!sessionId) {
      return NextResponse.json({ error: 'sessionId is required' }, { status: 400 });
    }

    const authUser = await getAuthenticatedUser();
    const supabase = await createClient();

    if (authUser?.id) {
      await supabase
        .from('interview_sessions')
        .delete()
        .eq('id', sessionId)
        .eq('user_id', authUser.id);
    }

    return NextResponse.json({ success: true, deletedSessionId: sessionId });
  } catch (err) {
    console.error('[InterviewSession] DELETE error:', err);
    return NextResponse.json({ error: 'Failed to delete interview session' }, { status: 500 });
  }
}
