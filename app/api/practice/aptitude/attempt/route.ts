/**
 * /api/practice/aptitude/attempt
 *
 * POST  { attemptType, category?, topic?, questionIds[], answers[], negativeMarking }
 *       Saves the attempt and returns score, accuracy, time-per-question, weak topics.
 */

import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/utils/supabase/server';

const AttemptSchema = z.object({
  attemptType:     z.enum(['drill', 'full_test']),
  category:        z.string().optional(),
  topic:           z.string().optional(),
  negativeMarking: z.boolean().default(false),
  timeTakenSecs:   z.number().int().min(0),
  answers: z.array(z.object({
    questionId:      z.string().uuid(),
    selectedOption:  z.string().nullable(),
    isCorrect:       z.boolean().optional(),
    timeTakenSecs:   z.number().int().min(0),
    isMarkedReview:  z.boolean().default(false),
  })),
});

export async function POST(req: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 });

  const body = await req.json();
  const parsed = AttemptSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid request', details: parsed.error.flatten() }, { status: 400 });
  }

  const { attemptType, category, topic, negativeMarking, timeTakenSecs, answers } = parsed.data;

  // Authoritative server-side answer verification against aptitude_questions (never trust client isCorrect)
  const qIds = Array.from(new Set(answers.map((a) => a.questionId)));
  const questionMap = new Map<string, { correct_option: string; topic: string; explanation?: string }>();
  if (qIds.length > 0) {
    const { data: dbQs } = await supabase
      .from('aptitude_questions')
      .select('id, correct_option, topic, explanation')
      .in('id', qIds);
    for (const row of (dbQs ?? []) as Array<{ id: string; correct_option: string; topic: string; explanation?: string }>) {
      questionMap.set(row.id, row);
    }
  }

  const gradedAnswers = answers.map((a) => {
    const dbQ = questionMap.get(a.questionId);
    const hasSelected = a.selectedOption !== null && a.selectedOption.trim().length > 0;
    const serverIsCorrect = dbQ
      ? hasSelected && a.selectedOption!.trim().toUpperCase() === String(dbQ.correct_option || '').trim().toUpperCase()
      : false;
    return {
      ...a,
      isCorrect: serverIsCorrect,
      hasSelected,
      topic: dbQ?.topic || topic || 'Aptitude',
      correctOption: dbQ?.correct_option || null,
      explanation: dbQ?.explanation || null,
    };
  });

  const totalQuestions = gradedAnswers.length;
  const correctCount   = gradedAnswers.filter((a) => a.isCorrect).length;
  const wrongCount     = gradedAnswers.filter((a) => !a.isCorrect && a.hasSelected).length;

  // Score with optional negative marking (−0.25 per wrong), floored at 0
  const rawScore     = Math.max(0, correctCount - (negativeMarking ? wrongCount * 0.25 : 0));
  const scorePercent = totalQuestions > 0
    ? Math.round((rawScore / totalQuestions) * 100 * 100) / 100
    : 0;

  // Save attempt
  const { data: attempt, error: attemptErr } = await supabase
    .from('aptitude_attempts')
    .insert({
      user_id:          user.id,
      attempt_type:     attemptType,
      category,
      topic,
      started_at:       new Date(Date.now() - timeTakenSecs * 1000).toISOString(),
      finished_at:      new Date().toISOString(),
      total_questions:  totalQuestions,
      correct_count:    correctCount,
      score_percent:    scorePercent,
      time_taken_secs:  timeTakenSecs,
      negative_marking: negativeMarking,
      status:           'completed',
    })
    .select('id')
    .single();

  if (attemptErr || !attempt) {
    return NextResponse.json({ error: 'Failed to save attempt' }, { status: 500 });
  }

  // Save individual answers using server-verified correctness
  const answerRows = gradedAnswers.map((a) => ({
    attempt_id:      attempt.id,
    user_id:         user.id,
    question_id:     a.questionId,
    selected_option: a.selectedOption,
    is_correct:      a.isCorrect,
    is_marked_review: a.isMarkedReview,
    time_taken_secs: a.timeTakenSecs,
  }));

  await supabase.from('aptitude_answers').insert(answerRows);

  // Find weak topics from server-verified incorrect/unanswered questions
  const topicCounts: Record<string, number> = {};
  gradedAnswers
    .filter((a) => !a.isCorrect)
    .forEach((a) => {
      topicCounts[a.topic] = (topicCounts[a.topic] ?? 0) + 1;
    });
  const weakTopics: string[] = Object.entries(topicCounts)
    .sort((a, b) => b[1] - a[1])
    .map(([t]) => t)
    .slice(0, 5);

  // Push weak topics to learning_roadmaps
  for (const wt of weakTopics) {
    const { data: existing } = await supabase
      .from('learning_roadmaps')
      .select('id')
      .eq('user_id', user.id)
      .eq('topic', wt)
      .single();

    if (!existing) {
      await supabase.from('learning_roadmaps').insert({
        user_id:            user.id,
        topic:              wt,
        category:           'Aptitude',
        status:             'To Learn',
        estimated_minutes:  20,
        resources:          JSON.stringify([]),
      });
    }
  }

  // Update user_progress.questions_solved
  try {
    const { error: rpcError } = await supabase.rpc('increment_questions_solved', {
      p_user_id: user.id,
      p_count:   correctCount,
    });
    if (rpcError) throw rpcError;
  } catch {
    // Fallback if RPC doesn't exist
    const { data } = await supabase
      .from('user_progress')
      .select('questions_solved')
      .eq('user_id', user.id)
      .single();

    if (data) {
      await supabase
        .from('user_progress')
        .update({ questions_solved: (data.questions_solved ?? 0) + correctCount })
        .eq('user_id', user.id);
    }
  }

  return NextResponse.json({
    attemptId:    attempt.id,
    totalQuestions,
    correctCount,
    wrongCount,
    unansweredCount: totalQuestions - correctCount - wrongCount,
    scorePercent,
    accuracyPercent: totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0,
    weakTopics,
    timeTakenSecs,
    questionReview: gradedAnswers.map((a) => ({
      questionId: a.questionId,
      selectedOption: a.selectedOption,
      correctOption: a.correctOption,
      isCorrect: a.isCorrect,
      explanation: a.explanation,
      topic: a.topic,
    })),
  });
}
