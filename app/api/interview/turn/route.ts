/**
 * /api/interview/turn
 *
 * Processes one student turn:
 *   1. Validates the answer
 *   2. Runs the Dialog Manager to decide next move + generate next question
 *   3. Saves question + answer to DB
 *   4. Updates interview_memory
 *   5. Logs the turn event
 *
 * POST body (zod-validated):
 *   sessionId, turnIndex, studentAnswer, lastQuestion, lastQuestionCategory,
 *   lastQuestionId, totalTurns, profile, projects, interviewType, difficulty,
 *   mode, targetRole, companyName?, panelInterviewerName?, isFirstTimerMode?
 *
 * Returns:
 *   { next: TurnOutput, memory: { topicsAsked, weakAreasDetected } }
 */

import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/utils/supabase/server';
import { getAuthenticatedUser } from '@/lib/auth/serverAuth';
import { practiceDb } from '@/lib/db/nodeDb';
import { evaluateAnswerIntelligently, computeAdaptiveNextQuestion, buildContextualFollowUp } from '@/lib/ai/interview-intelligence';
import { decideAdaptiveDifficulty, getTopicPerformanceSummary, normalizeTopic } from '@/lib/ai/adaptive-engine';
import { buildKnowledgeContext, retrieveKnowledge } from '@/lib/rag/knowledgeBase';
import { learningStore } from '@/lib/ai/learningStore';
import { getStudentLongTermMemory } from '@/lib/ai/studentMemory';
import { getQuestionsForTrack } from '@/lib/interview/questionBank';
import { computeVoiceMetrics } from '@/lib/interview/agentPrompts';
import { classifyCandidateIntent, buildNonAnswerReply } from '@/lib/interview/intent';

export const runtime = 'nodejs';
export const maxDuration = 30;

const dailyTurnCounter = new Map<string, { day: string; count: number }>();
const MAX_DAILY_TURNS = 250;

function checkDailyTurnLimit(userId: string): boolean {
  const day = new Date().toISOString().slice(0, 10);
  const entry = dailyTurnCounter.get(userId);
  if (!entry || entry.day !== day) {
    dailyTurnCounter.set(userId, { day, count: 1 });
    return true;
  }
  if (entry.count >= MAX_DAILY_TURNS) return false;
  entry.count += 1;
  return true;
}

const TurnSchema = z.object({
  sessionId: z.string().min(1),
  turnIndex: z.number().int().min(0),
  totalTurns: z.number().int().min(3).max(20),
  studentAnswer: z.string().max(5000),
  lastQuestion: z.string(),
  lastQuestionCategory: z.string(),
  lastQuestionId: z.string().nullish().transform((v) => v ?? undefined),
  interviewType: z.enum(['Technical', 'HR', 'Behavioral', 'DSA', 'Project', 'Full Interview', 'Company Simulation']),
  difficulty: z.enum(['Beginner', 'Intermediate', 'Advanced']),
  mode: z.enum(['Friendly', 'Professional', 'Strict', 'Pressure']),
  targetRole: z.string(),
  companyName: z.string().nullish().transform((v) => v ?? undefined),
  experienceLevel: z.string().nullish().transform((v) => v ?? undefined),
  panelInterviewerName: z.string().nullish().transform((v) => v ?? undefined),
  isFirstTimerMode: z.boolean().optional().default(false),
  difficultyPolicy: z.enum(['FIXED', 'ADAPTIVE', 'CHALLENGE']).optional(),
  language: z.enum(['English', 'Kannada', 'Hindi']).optional().default('English'),
  answerMode: z.enum(['voice', 'text']).optional().default('voice'),
  jobDescription: z.string().max(4000).optional(),
  voiceDurationSec: z.number().min(0).max(1800).optional(),
  longPauses: z.number().int().min(0).max(100).optional().default(0),
  followUpCount: z.number().int().min(0).max(5).optional().default(0),
  skipped: z.boolean().optional().default(false),
  conversationHistory: z.array(z.object({
    role: z.enum(['ai', 'user']),
    text: z.string().max(5000),
    category: z.string().optional(),
  })).max(30).optional().default([]),
  profile: z.object({
    id: z.string(),
    fullName: z.string(),
    cgpa: z.number().optional(),
    college: z.string().optional(),
    branch: z.string().optional(),
    targetRole: z.string().optional(),
  }),
  projects: z.array(z.object({
    id: z.string(),
    title: z.string(),
    description: z.string(),
    techStack: z.array(z.string()),
    verificationStatus: z.string().optional(),
  })).optional().default([]),
});

export async function POST(req: Request) {
  if (!req.headers.get('accept')?.includes('application/x-ndjson')) {
    return handleInterviewTurn(req);
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const emit = (event: Record<string, unknown>) => {
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        } catch {
          // The client may have disconnected while generation was in progress.
        }
      };

      void handleInterviewTurn(req.clone(), (text, replace) => emit({ type: replace ? 'replace' : 'delta', text }))
        .then(async (response) => {
          const payload = await response.json().catch(() => ({ error: 'Invalid interview response.' }));
          emit({
            type: response.ok ? 'result' : 'error',
            status: response.status,
            payload,
          });
        })
        .catch((error) => {
          emit({
            type: 'error',
            status: 500,
            payload: { error: error instanceof Error ? error.message : 'Interview turn failed.' },
          });
        })
        .finally(() => {
          try {
            controller.close();
          } catch {
            // The client may have disconnected before the response completed.
          }
        });
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'X-Accel-Buffering': 'no',
    },
  });
}

async function handleInterviewTurn(req: Request, onSpeechDelta?: (delta: string, replace?: boolean) => void): Promise<Response> {
  const startMs = Date.now();
  let timeToFirstTokenMs: number | null = null;
  let timeToFirstQuestionMs: number | null = null;

  try {
    const body = await req.json();
    const parsed = TurnSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid request', details: parsed.error.flatten() }, { status: 400 });
    }

    const studentAnswer = parsed.data.studentAnswer.trim();
    if (studentAnswer.split(/\s+/).filter(Boolean).length < 2) {
      return NextResponse.json({
        error: 'The answer is too short to evaluate. Finish speaking, or type a complete answer, then submit.',
      }, { status: 400 });
    }

    const {
      sessionId, turnIndex, totalTurns,
      lastQuestion, lastQuestionCategory, lastQuestionId,
      interviewType, difficulty, mode, targetRole,
      companyName, experienceLevel, panelInterviewerName, isFirstTimerMode,
      profile, projects, conversationHistory,
    } = parsed.data;

    const authUser = await getAuthenticatedUser();
    const userId = authUser?.id || profile.id || 'student-demo';
    if (!checkDailyTurnLimit(userId)) {
      return NextResponse.json(
        { error: 'Daily interview turn limit reached. Please try again tomorrow.' },
        { status: 429 }
      );
    }

    // Backend state guard: do not accept turns for completed/expired sessions
    let sessionRow: any = null;
    try {
      sessionRow = practiceDb.getInterviewSession(sessionId);
      if (sessionRow) {
        if (authUser?.id && sessionRow.userId && sessionRow.userId !== authUser.id && sessionRow.userId !== 'student-demo') {
          return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
        }
        if (sessionRow.status === 'Completed' || sessionRow.dialogState === 'COMPLETED') {
          return NextResponse.json({ error: 'Interview session is already completed', dialogState: 'COMPLETED' }, { status: 409 });
        }
        if (sessionRow.deadlineAt && Date.now() > new Date(sessionRow.deadlineAt).getTime()) {
          practiceDb.updateInterviewSession(sessionId, { status: 'Completed', dialogState: 'COMPLETED', completedAt: new Date().toISOString() });
          return NextResponse.json({ error: 'Interview time has expired', dialogState: 'COMPLETED' }, { status: 409 });
        }
      }
    } catch {}

    if (onSpeechDelta) {
      const preview = turnIndex + 1 >= totalTurns
        ? {
            acknowledgment: 'Thank you for walking me through that.',
            nextQuestion: 'That concludes our interview. I am compiling your placement assessment now.',
          }
        : buildContextualFollowUp(studentAnswer);
      onSpeechDelta(`${preview.acknowledgment} ${preview.nextQuestion}`, true);
      timeToFirstQuestionMs = Date.now() - startMs;
    }

    // 1. Load memory & past turns from SQLite / Supabase
    let topicsAsked: string[] = [lastQuestionCategory];
    let questionsAsked: string[] = [lastQuestion];
    const weakAreasDetected: string[] = [];
    const strongAreasDetected: string[] = [];

    try {
      const pastTurns = practiceDb.getInterviewTurns(sessionId);
      if (pastTurns.length > 0) {
        topicsAsked = Array.from(new Set([...pastTurns.map((t: any) => t.category), lastQuestionCategory]));
        questionsAsked = pastTurns.map((t: any) => t.questionText);
      }
    } catch {}

    // 2. Retrieve relevant knowledge (RAG) - non-blocking on failure
    const retrievalStartMs = Date.now();
    let knowledgeContext = '';
    let knowledgeSources: any[] = [];
    let retrievalTimings = { embeddingMs: 0, vectorSearchMs: 0, localSearchMs: 0 };
    try {
      const ragQuery = `${targetRole} ${interviewType} ${lastQuestionCategory} ${lastQuestion} ${companyName || ''}`.trim();
      const rag = await retrieveKnowledge({
        query: ragQuery,
        filters: {
          jobRole: targetRole,
          company: companyName || undefined,
          topic: lastQuestionCategory || undefined,
        },
        matchCount: 4,
        minSimilarity: 0.4,
        fallbackToUnfiltered: true,
        cacheQueryEmbedding: true,
        timeoutMs: 120,
      });
      knowledgeSources = rag.results || [];
      knowledgeContext = buildKnowledgeContext(knowledgeSources);
      retrievalTimings = rag.timings || retrievalTimings;
    } catch (ragErr) {
      console.warn('[InterviewTurn] RAG retrieval warning:', ragErr);
    }
    const retrievalLatencyMs = Date.now() - retrievalStartMs;

    // 2.5 Intent Layer: classify before evaluation so social/meta/noise turns are never scored
    if (!parsed.data.skipped) {
      const intentResult = await classifyCandidateIntent({
        rawText: studentAnswer,
        currentQuestion: lastQuestion,
        stage: lastQuestionCategory || 'Interview',
        recentTurns: (conversationHistory || []).slice(-6).map((t) => ({ role: t.role, text: t.text })),
      });

      if (intentResult.intent !== 'ANSWER') {
        const questionsLeft = Math.max(0, totalTurns - turnIndex);
        const reply = buildNonAnswerReply({
          intent: intentResult.intent,
          currentQuestion: lastQuestion,
          questionsLeft,
        });
        const spokenReply = [reply.acknowledgment, reply.nextQuestion].filter(Boolean).join(' ').trim();
        onSpeechDelta?.(spokenReply, true);
        return NextResponse.json({
          conversation: {
            acknowledgment: reply.acknowledgment,
            answer_analysis: '',
            score: 0,
            score_out_of_10: 0,
            feedback: '',
            next_question: reply.nextQuestion,
            difficulty: difficulty.toLowerCase(),
            conversation_complete: false,
            spoken_text: spokenReply,
          },
          next: {
            acknowledgment: reply.acknowledgment,
            questionText: reply.nextQuestion,
            nextQuestionText: reply.nextQuestion,
            category: lastQuestionCategory,
            currentDifficulty: difficulty,
            expectedConcepts: [],
            answerAnalysis: '',
            feedback: '',
            isInterviewComplete: false,
            isNonAnswer: true,
            intent: intentResult.intent,
          },
          intent: intentResult.intent,
          memory: { topicsAsked: [], weakAreasDetected: [] },
        });
      }
    }

    // 3. Intelligent Multi-Rubric Evaluation (Technical accuracy, Relevance, Communication, Structure, Problem-solving)
    const evaluationStartMs = Date.now();
    const bankQuestion = getQuestionsForTrack(targetRole, interviewType, difficulty, companyName)
      .find((question) => question.questionText === lastQuestion)
      || (lastQuestionId ? practiceDb.getInterviewQuestionById(lastQuestionId) : null);
    const evaluation = await evaluateAnswerIntelligently({
      questionText: lastQuestion,
      category: lastQuestionCategory,
      studentAnswer,
      difficulty,
      targetRole,
      expectedConcepts: bankQuestion?.expectedConcepts,
      evaluationCriteria: bankQuestion?.evaluationCriteria,
      knowledgeContext,
      fastMode: true,
    });
    const evaluationLatencyMs = Date.now() - evaluationStartMs;

    // 3. Backend-controlled adaptive difficulty decision
    const sessionDifficulty = (sessionRow?.difficulty || difficulty) as 'Beginner' | 'Intermediate' | 'Advanced';
    const sessionPolicy = (parsed.data.difficultyPolicy || sessionRow?.difficultyPolicy || 'ADAPTIVE') as 'FIXED' | 'ADAPTIVE' | 'CHALLENGE';
    const topic = normalizeTopic(lastQuestionCategory);
    try {
      practiceDb.recordTopicPerformance({ userId, sessionId, topic, score: evaluation.overallScore });
    } catch {}
    const difficultyDecision = decideAdaptiveDifficulty({
      userId,
      sessionId,
      topic,
      currentDifficulty: sessionDifficulty,
      policy: sessionPolicy,
      latestEvaluationScore: evaluation.overallScore,
      evaluationConfidence: (evaluation as any).evaluationConfidence,
      askedCountForTopic: turnIndex + 1,
    });
    if (difficultyDecision.changed) {
      try {
        practiceDb.recordDifficultyChange({
          sessionId, userId, topic,
          previousDifficulty: difficultyDecision.previousDifficulty,
          nextDifficulty: difficultyDecision.nextDifficulty,
          reason: difficultyDecision.reason,
          questionNumber: turnIndex + 1,
        });
      } catch {}
    }

    // 4. Adaptive Question Progression Engine (uses backend-decided difficulty)
    const questionGenerationStartMs = Date.now();
    const adaptiveResult = await computeAdaptiveNextQuestion({
      sessionId,
      turnIndex,
      totalTurns,
      targetRole,
      interviewType,
      companyName,
      currentDifficulty: difficultyDecision.nextDifficulty,
      lastQuestion,
      lastQuestionCategory,
      studentAnswer,
      questionsAsked,
      evaluation,
      knowledgeContext,
      conversationHistory,
      onSpeechDelta: onSpeechDelta
        ? (delta, replace) => {
            if (!replace && timeToFirstTokenMs === null && delta) timeToFirstTokenMs = Date.now() - startMs;
            onSpeechDelta(delta, replace);
          }
        : undefined,
    });
    const questionGenerationLatencyMs = Date.now() - questionGenerationStartMs;
    const llmLatencyMs = evaluationLatencyMs + questionGenerationLatencyMs;

    // 4. Save current turn to SQLite + conversational memory
    const currentTurnId = `turn_${sessionId}_${turnIndex}`;
    const nextQuestionNumber = turnIndex + 2;
    const updatedQuestionsAsked = Array.from(new Set([...questionsAsked, adaptiveResult.nextQuestionText].filter(Boolean)));
    const updatedTopicsCovered = Array.from(new Set([...topicsAsked, adaptiveResult.category].filter(Boolean)));
    const nextDialogState = adaptiveResult.isInterviewComplete ? 'COMPLETED' : 'ASKING_QUESTION';
    const persistedEvaluation = {
      ...evaluation,
      feedback: adaptiveResult.feedback,
      acknowledgment: adaptiveResult.acknowledgment,
      answerAnalysis: adaptiveResult.answerAnalysis,
      followUpQuestion: adaptiveResult.nextQuestionText,
      followUpCategory: adaptiveResult.category,
      followUpExpectedConcepts: adaptiveResult.expectedConcepts,
      knowledgeEvidence: knowledgeSources.slice(0, 3).map((source: any) => ({
        documentTitle: source.documentTitle,
        sourceUrl: source.sourceUrl,
        content: String(source.content || '').slice(0, 1200),
      })),
    };

    const sqlitePersistenceStartMs = Date.now();
    try {
      practiceDb.saveInterviewTurn({
        id: currentTurnId,
        sessionId,
        userId,
        turnIndex,
        questionText: lastQuestion,
        category: lastQuestionCategory,
        studentAnswer,
        answerScore: evaluation.overallScore,
        evaluation: persistedEvaluation,
      });

      practiceDb.saveInterviewMessage({
        id: `interview_message_${sessionId}_${turnIndex}_candidate`,
        sessionId,
        userId,
        speaker: 'user',
        message: studentAnswer,
        questionNumber: turnIndex + 1,
        metadata: { turnIndex, category: lastQuestionCategory, questionText: lastQuestion, evaluation: persistedEvaluation },
      });

      // Record next adaptive question if interview continues
      if (!adaptiveResult.isInterviewComplete) {
        practiceDb.saveInterviewTurn({
          id: `turn_${sessionId}_${turnIndex + 1}`,
          sessionId,
          userId,
          turnIndex: turnIndex + 1,
          questionText: adaptiveResult.nextQuestionText,
          category: adaptiveResult.category,
        });
        practiceDb.saveInterviewMessage({
          id: `interview_message_${sessionId}_${turnIndex}_interviewer`,
          sessionId,
          userId,
          speaker: 'ai',
          message: adaptiveResult.nextQuestionText,
          questionNumber: nextQuestionNumber,
          metadata: {
            turnIndex: turnIndex + 1,
            category: adaptiveResult.category,
            action: 'ASK_QUESTION',
            acknowledgment: adaptiveResult.acknowledgment,
            answerAnalysis: adaptiveResult.answerAnalysis,
            feedback: adaptiveResult.feedback,
            expectedConcepts: adaptiveResult.expectedConcepts,
          },
        });
      }

      practiceDb.updateInterviewSession(sessionId, {
        status: adaptiveResult.isInterviewComplete ? 'Completed' : 'In Progress',
        difficulty: difficultyDecision.nextDifficulty,
        dialogState: nextDialogState,
        currentQuestionNumber: adaptiveResult.isInterviewComplete ? nextQuestionNumber - 1 : nextQuestionNumber,
        currentQuestion: adaptiveResult.nextQuestionText,
        questionsAsked: updatedQuestionsAsked,
        topicsCovered: updatedTopicsCovered,
        lastEvaluation: evaluation,
        completedAt: adaptiveResult.isInterviewComplete ? new Date().toISOString() : undefined,
      });
      if (!adaptiveResult.isInterviewComplete) {
        practiceDb.recordQuestionHistory({
          sessionId, userId, questionNumber: nextQuestionNumber,
          questionText: adaptiveResult.nextQuestionText,
          topic: adaptiveResult.category, difficulty: difficultyDecision.nextDifficulty,
          source: 'gemini',
        });
      }
    } catch (dbErr) {
      console.warn('[InterviewTurn] SQLite turn save warning:', dbErr);
    }
    const sqlitePersistenceMs = Date.now() - sqlitePersistenceStartMs;

    // 5. Calculate cumulative running performance metrics across answered turns
    let allTurns: any[] = [];
    try {
      allTurns = practiceDb.getInterviewTurns(sessionId).filter((t: any) => t.studentAnswer);
    } catch {}

    const evalScores: number[] = allTurns.map((t: any) => t.evaluation?.overallScore || t.answerScore || 70);
    const avgScore = evalScores.length > 0
      ? Math.round(evalScores.reduce((a: number, b: number) => a + b, 0) / evalScores.length)
      : evaluation.overallScore;

    const commScore = evaluation.communicationClarity;
    const techScore = evaluation.technicalAccuracy;
    const clarityScore = evaluation.answerStructure;
    const problemSolvingScore = evaluation.problemSolving;
    const confScore = Math.min(95, Math.max(60, Math.round(commScore * 0.5 + clarityScore * 0.5)));

    // Competency breakdown
    const competencies = {
      technicalKnowledge: techScore,
      problemSolving: problemSolvingScore,
      communication: commScore,
      leadership: Math.min(95, Math.max(60, Math.round((commScore + confScore) / 2))),
      teamwork: Math.min(95, Math.max(65, Math.round((commScore * 0.6 + clarityScore * 0.4)))),
    };

    // Actionable suggestions based on real answer
    const actionableSuggestions = [
      evaluation.feedbackImprovement,
      evaluation.conceptsMissed.length > 0
        ? `Remember to touch upon ${evaluation.conceptsMissed.slice(0, 2).join(' and ')}.`
        : 'Quantify your measurable impact and address performance trade-offs.',
      evaluation.answerStructure < 75
        ? 'Structure answers with problem context, technical action, and tangible outcome.'
        : 'State assumptions explicitly before proposing system architecture.',
    ].slice(0, 3);

    let mentorMessage = "You're doing well. Keep your answers focused on real technical decisions.";
    if (evaluation.isExcelling) mentorMessage = "Exceptional depth! Pushing into advanced architectural constraints.";
    else if (evaluation.isStruggling) mentorMessage = "Try to elaborate more on the exact technical mechanics and architecture.";
    else if (commScore < 70) mentorMessage = "Good points. Focus on speaking with steady cadence and fewer pauses.";

    // 6. Non-blocking Supabase sync so turn latency stays sub-second
    const supabasePersistenceStartMs = Date.now();
    void (async () => {
      try {
        const supabase = await createClient();
        await supabase.from('interview_turn_events').insert({
          session_id: sessionId,
          user_id: userId,
          turn_index: turnIndex + 1,
          event_type: 'answer_received',
          event_data: {
            answerWordCount: studentAnswer.split(/\s+/).length,
            adaptiveLevel: adaptiveResult.currentDifficulty,
            overallScore: evaluation.overallScore,
          },
          latency_ms: Date.now() - startMs,
        }).abortSignal(AbortSignal.timeout(1000));
      } catch {}
    })();
    const supabaseEventPersistenceMs = 0;
    const databasePersistenceMs = sqlitePersistenceMs + supabaseEventPersistenceMs;

    const topicSummary = getTopicPerformanceSummary(userId, sessionId);
    const adaptivePayload = {
      policy: sessionPolicy,
      currentDifficulty: difficultyDecision.nextDifficulty,
      previousDifficulty: difficultyDecision.previousDifficulty,
      difficultyChanged: difficultyDecision.changed,
      difficultyReason: difficultyDecision.reason,
      cooldownActive: difficultyDecision.cooldownActive,
      topic: difficultyDecision.topic,
      topicAverage: difficultyDecision.topicAverage,
      recentTopicScores: difficultyDecision.recentScores,
      strongTopics: topicSummary.strongTopics,
      weakTopics: topicSummary.weakTopics,
      topicPerformance: topicSummary.topics.slice(0, 12),
    };

    if (!adaptiveResult.nextQuestionText || adaptiveResult.nextQuestionText.trim().length < 8) {
      return NextResponse.json({
        error: 'The interviewer could not form the next question. Your answer is saved on screen — press Submit answer to retry.',
      }, { status: 502 });
    }

    const totalLatencyMs = Date.now() - startMs;
    const avgSim = knowledgeSources.length > 0
      ? knowledgeSources.reduce((acc: number, s: any) => acc + (Number(s.similarity) || 0), 0) / knowledgeSources.length
      : 0;
    try {
      learningStore.recordInteraction({
        userId,
        sessionId,
        questionText: lastQuestion,
        studentAnswer,
        aiAnswer: adaptiveResult.spokenText,
        category: lastQuestionCategory,
        subject: topic,
        topic,
        retrievedReferences: knowledgeSources.slice(0, 4).map((s: any) => ({
          documentTitle: s.documentTitle,
          sourceUrl: s.sourceUrl,
          similarity: s.similarity,
        })),
        evaluation,
        modelVersion: process.env.GEMINI_MODEL || 'gemini-3.5-flash',
        promptVersion: 'prism-turn-v2',
        latencyMs: totalLatencyMs,
        sourceSupportScore: Number(avgSim.toFixed(3)),
        hallucinationRisk: knowledgeSources.length > 0 ? 'low' : 'medium',
      });
    } catch {}

    const studentMemory = getStudentLongTermMemory(userId);
    const voiceMetrics =
      parsed.data.answerMode === 'voice' && parsed.data.voiceDurationSec
        ? computeVoiceMetrics(parsed.data.studentAnswer, parsed.data.voiceDurationSec, parsed.data.longPauses)
        : undefined;

    // Non-blocking Supabase interview_turns persistence
    void (async () => {
      try {
        const supabase = await createClient();
        const baseOrder = turnIndex * 2 + 2;
        await supabase.from('interview_turns').insert([
          {
            session_id: sessionId,
            order_no: baseOrder,
            kind: 'answer',
            text: parsed.data.skipped ? '[Skipped]' : parsed.data.studentAnswer,
            scores: evaluation,
            feedback: {
              acknowledgment: adaptiveResult.acknowledgment,
              answerAnalysis: adaptiveResult.answerAnalysis,
              feedback: adaptiveResult.feedback,
              voiceMetrics,
            },
          },
          ...(adaptiveResult.nextQuestionText && !adaptiveResult.isInterviewComplete
            ? [
                {
                  session_id: sessionId,
                  order_no: baseOrder + 1,
                  kind: adaptiveResult.category?.toLowerCase().includes('follow') ? 'followup' : 'question',
                  text: adaptiveResult.nextQuestionText,
                },
              ]
            : []),
        ]).abortSignal(AbortSignal.timeout(1200));
      } catch {}
    })();

    const conversation = {
      acknowledgment: adaptiveResult.acknowledgment,
      answer_analysis: adaptiveResult.answerAnalysis,
      score: evaluation.overallScore,
      score_out_of_10: Number((evaluation.overallScore / 10).toFixed(1)),
      feedback: adaptiveResult.feedback,
      next_question: adaptiveResult.nextQuestionText,
      difficulty: adaptiveResult.difficultyLabel,
      conversation_complete: adaptiveResult.isInterviewComplete,
      spoken_text: adaptiveResult.spokenText,
    };

    return NextResponse.json({
      conversation,
      performance: {
        retrievalLatencyMs,
        retrievalEmbeddingMs: retrievalTimings.embeddingMs,
        vectorSearchMs: retrievalTimings.vectorSearchMs,
        localSearchMs: retrievalTimings.localSearchMs,
        evaluationLatencyMs,
        questionGenerationLatencyMs,
        llmLatencyMs,
        timeToFirstTokenMs,
        timeToFirstQuestionMs,
        sqlitePersistenceMs,
        supabaseEventPersistenceMs,
        databasePersistenceMs,
        totalLatencyMs,
        ragChunksReturned: knowledgeSources.length,
      },
      studentMemory,
      next: {
        questionText: adaptiveResult.nextQuestionText,
        category: adaptiveResult.category,
        isInterviewComplete: adaptiveResult.isInterviewComplete,
        expectedKeyPoints: adaptiveResult.expectedConcepts,
        questionId: `turn_${sessionId}_${turnIndex + 1}`,
        currentDifficulty: adaptiveResult.currentDifficulty,
      },
      evaluation,
      voiceMetrics,
      runningScores: {
        overallScore: avgScore,
        communication: commScore,
        technicalKnowledge: techScore,
        confidence: confScore,
        answerClarity: clarityScore,
        problemSolving: problemSolvingScore,
        mentorMessage,
        competencies,
        actionableSuggestions,
        answeredTurnsCount: allTurns.length,
        currentDifficulty: adaptiveResult.currentDifficulty,
      },
      memory: {
        topicsAsked: updatedTopicsCovered,
        questionsAsked: updatedQuestionsAsked,
        weakAreasDetected: evaluation.isStruggling ? [...weakAreasDetected, lastQuestionCategory] : weakAreasDetected,
        strongAreasDetected: evaluation.isExcelling ? [...strongAreasDetected, lastQuestionCategory] : strongAreasDetected,
        totalTurns: turnIndex + 1,
      },
      dialogState: nextDialogState,
      interviewStatus: adaptiveResult.isInterviewComplete ? 'COMPLETED' : 'IN_PROGRESS',
      structuredResponse: {
        action: adaptiveResult.isInterviewComplete ? 'COMPLETE' : 'ASK_QUESTION',
        message: adaptiveResult.nextQuestionText,
        topic: adaptiveResult.category,
        difficulty: adaptiveResult.currentDifficulty.toUpperCase(),
        question_number: adaptiveResult.isInterviewComplete ? turnIndex + 1 : nextQuestionNumber,
        follow_up_required: evaluation.isStruggling || evaluation.isExcelling,
        interview_status: adaptiveResult.isInterviewComplete ? 'COMPLETED' : 'IN_PROGRESS',
      },
      adaptive: adaptivePayload,
      rag: {
        used: knowledgeSources.length > 0,
        sources: knowledgeSources.slice(0, 4).map((s: any) => ({
          documentTitle: s.documentTitle, topic: s.topic, category: s.category, sourceUrl: s.sourceUrl, similarity: s.similarity,
        })),
      },
    });
  } catch (err) {
    console.error('[/api/interview/turn] Error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
