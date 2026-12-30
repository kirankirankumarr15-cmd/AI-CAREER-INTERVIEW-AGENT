/**
 * /api/interview/finish
 *
 * PRISM Phase 3 InterviewAI Evaluation:
 *   1. Loads all answered questions and transcript from DB/request
 *   2. Generates 4-metric scores:
 *      - Communication
 *      - Technical Accuracy
 *      - Structure
 *      - Estimated Interview Confidence (strictly observable signals)
 *   3. Generates per-question model answers marked as "AI-suggested example"
 *   4. Compares with student's previous interview attempts
 *   5. Saves to interview_sessions and user_progress
 */

import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/utils/supabase/server';
import { getAuthenticatedUser } from '@/lib/auth/serverAuth';
import { practiceDb } from '@/lib/db/nodeDb';
import { generatePrismJSON } from '@/lib/ai/claude';
import { INTERVIEW_QUESTION_BANK } from '@/lib/interview/questionBank';
import {
  CENTRAL_RUBRIC_VERSION,
  computeInterviewRubricBreakdown,
  isEmptyOrSkippedAnswer,
  type InterviewRubricBreakdown,
} from '@/lib/evaluation/centralEngine';

export interface MetricEvaluation {
  score: number;
  evidence: string;
  howToImprove: string;
}

export interface QuestionModelAnswer {
  questionId: string;
  questionText: string;
  studentAnswer: string;
  category: string;
  score: number;
  feedback: string;
  modelAnswer: string; // "AI-suggested example"
}

export interface PrismFinalReport {
  overallScore: number;
  communication: MetricEvaluation;
  technicalAccuracy: MetricEvaluation;
  structure: MetricEvaluation;
  estimatedConfidence: MetricEvaluation;
  strongAreas: string[];
  weakAreas: string[];
  recommendations: string[];
  questionEvaluations: QuestionModelAnswer[];
  totalTurns: number;
  completedAt: string;
  rubricVersion?: string;
  rubricBreakdown?: InterviewRubricBreakdown;
  readinessLevel?: 'Placement Ready' | 'Developing' | 'Needs Foundation';
  evaluationStatus?: 'EVALUATED' | 'FAILED';
  previousAttemptsComparison?: {
    attemptCount: number;
    scoreTrend: Array<{ date: string; score: number; role: string }>;
    changeFromLast: number;
  };
}

const FinishSchema = z.object({
  sessionId: z.string(),
  transcript: z.array(z.object({
    role: z.enum(['ai', 'user']),
    text: z.string(),
    questionId: z.string().optional(),
    category: z.string().optional(),
  })).optional(),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = FinishSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid request', details: parsed.error.flatten() }, { status: 400 });
    }

    const { sessionId, transcript: clientTranscript } = parsed.data;
    const authUser = await getAuthenticatedUser();
    const userId = authUser?.id || 'student-demo';

    // 1. Fetch session info from SQLite and Supabase
    let sessionRole = 'Software Developer (SDE)';
    let sessionType = 'Technical';
    let previousSessions: Array<{ created_at: string; overall_score: number; target_role: string }> = [];
    let dbTurns: any[] = [];

    try {
      const sqliteSession = practiceDb.getInterviewSession(sessionId);
      if (sqliteSession) {
        if (authUser?.id && sqliteSession.userId && sqliteSession.userId !== authUser.id && sqliteSession.userId !== 'student-demo') {
          return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
        }
        // Idempotent retry: return existing finalized report if already completed with valid feedbackSummary
        if (
          String(sqliteSession.status).toLowerCase() === 'completed' &&
          sqliteSession.feedbackSummary &&
          typeof sqliteSession.feedbackSummary.overallScore === 'number'
        ) {
          return NextResponse.json({
            report: sqliteSession.feedbackSummary,
            sessionId,
            cached: true,
          });
        }
        sessionRole = sqliteSession.targetRole || sessionRole;
        sessionType = sqliteSession.interviewType || sessionType;
      }
      dbTurns = practiceDb.getInterviewTurns(sessionId);
      const prevs = practiceDb.getUserInterviewSessions(userId);
      previousSessions = prevs.map((p: any) => ({
        created_at: p.createdAt || p.completedAt || new Date().toISOString(),
        overall_score: p.overallScore ?? 0,
        target_role: p.targetRole,
      }));
    } catch {}

    // 2. Build complete transcript
    const turns = clientTranscript || [];
    const clientQuestionTurns: Array<{ qText: string; aText: string; category: string; qId: string }> = [];
    for (let i = 0; i < turns.length; i++) {
      if (turns[i].role === 'ai') {
        const nextUserTurn = turns.slice(i + 1).find((t) => t.role === 'user');
        clientQuestionTurns.push({
          qId: turns[i].questionId || `q-${i}`,
          qText: turns[i].text,
          category: turns[i].category || 'Technical',
          aText: nextUserTurn ? nextUserTurn.text : '(No spoken or typed response)',
        });
      }
    }
    const storedQuestionTurns = dbTurns
      .filter((turn: any) => typeof turn.studentAnswer === 'string' && turn.studentAnswer.trim())
      .map((turn: any) => ({
        qId: turn.id || `db-${turn.turnIndex}`,
        qText: turn.questionText,
        category: turn.category || 'Technical',
        aText: turn.studentAnswer,
      }));
    const questionTurns = storedQuestionTurns.length > 0 ? storedQuestionTurns : clientQuestionTurns;
    const formattedTranscript = questionTurns
      .map((turn) => `Interviewer: ${turn.qText}\nCandidate: ${turn.aText}`)
      .join('\n\n');
    const turnsWithEval = dbTurns.filter((turn: any) => turn.evaluation && typeof turn.evaluation.overallScore === 'number');
    const hasEvaluations = turnsWithEval.length > 0;
    const questionGrounding = questionTurns.map((turn, index) => {
      const evaluatedTurn = turnsWithEval.find((item: any) => item.turnIndex === index || item.questionText === turn.qText);
      const bankQuestion = INTERVIEW_QUESTION_BANK.find((item) => item.questionText === turn.qText);
      const evidence = Array.isArray(evaluatedTurn?.evaluation?.knowledgeEvidence)
        ? evaluatedTurn.evaluation.knowledgeEvidence
        : [];
      return {
        questionId: turn.qId,
        questionText: turn.qText,
        bankModelAnswer: bankQuestion?.modelAnswer || '',
        knowledgeEvidence: evidence,
      };
    });
    const verifiedReferenceMaterial = questionGrounding.map((item) => {
      const bankReference = item.bankModelAnswer
        ? `Curated model answer for ${item.questionId}: ${item.bankModelAnswer}`
        : '';
      const retrievedReferences = item.knowledgeEvidence.map((source: any) =>
        `[${source.documentTitle || 'Retrieved source'}${source.sourceUrl ? ` | ${source.sourceUrl}` : ''}] ${String(source.content || '').slice(0, 1200)}`
      ).join('\n');
      return [item.questionText, bankReference, retrievedReferences].filter(Boolean).join('\n');
    }).join('\n\n');

    // 3. AI Evaluation Prompt with strict 4-metric schema and per-question model answers
    const evalPrompt = `
You are the PRISM Senior Placement Assessment Lead evaluating a mock interview for the role of "${sessionRole}" (${sessionType} round).

TRANSCRIPT:
${formattedTranscript || 'No student turns recorded.'}

VERIFIED ANSWER REFERENCES (use only for the matching question; if none are supplied, state that no verified model answer is available):
${verifiedReferenceMaterial || 'No curated model answers or retrieved knowledge evidence were saved.'}

TASK:
1. Evaluate candidate objectively on exactly 4 metrics (0-100 score, evidence quote from transcript, actionable improvement tip):
   - "communication": clarity, articulation, concise delivery without excessive verbal filler.
   - "technicalAccuracy": precision of concepts, correct algorithms/system terminology, no false assertions.
   - "structure": logical sequencing (e.g. STAR method for HR, problem -> approach -> complexity for technical).
   - "estimatedConfidence": observable signals only (fluency, hesitation, pauses, self-corrections, definitive phrasing).
2. For each question asked, produce:
   - Score (0-100)
   - Diagnostic feedback (strengths & misses in student's answer)
   - "modelAnswer": an answer under 120 words grounded only in that question's verified references above. Do not add unsupported facts. If no reference exists, write "No verified model answer is available for this question."
3. Identify top 3 strong areas, top 3 weak areas, and 3 high-impact practice recommendations.

Return ONLY valid JSON matching this schema:
{
  "overallScore": 0,
  "communication": {
    "score": 0,
    "evidence": "Exact quote from the stored candidate transcript.",
    "howToImprove": "Specific improvement based on the candidate's actual answer."
  },
  "technicalAccuracy": {
    "score": 0,
    "evidence": "Exact technical claim from the stored candidate transcript.",
    "howToImprove": "Correct or clarify a specific technical point from the answer."
  },
  "structure": {
    "score": 0,
    "evidence": "Observed answer organization, or state that no answer was recorded.",
    "howToImprove": "One concrete structural improvement."
  },
  "estimatedConfidence": {
    "score": 0,
    "evidence": "Observable delivery cue from saved audio/transcription data, or state that it was unavailable.",
    "howToImprove": "Specific delivery suggestion supported by observed data."
  },
  "strongAreas": [],
  "weakAreas": [],
  "recommendations": [],
  "questionEvaluations": [
    {
      "questionId": "Question id from transcript.",
      "questionText": "Question text from transcript.",
      "studentAnswer": "Candidate answer from transcript.",
      "category": "Technical",
      "score": 0,
      "feedback": "Specific feedback grounded in the saved candidate answer.",
      "modelAnswer": "No verified model answer is available for this question."
    }
  ]
}
`;

    const answeredQuestionTurns = questionTurns.filter((qt) => !isEmptyOrSkippedAnswer(qt.aText));
    const answeredTurnCount = answeredQuestionTurns.length;

    const baseTech = hasEvaluations && answeredTurnCount > 0
      ? Math.round(turnsWithEval.reduce((sum: number, t: any) => sum + (t.evaluation.technicalAccuracy ?? 0), 0) / turnsWithEval.length)
      : 0;
    const baseComm = hasEvaluations && answeredTurnCount > 0
      ? Math.round(turnsWithEval.reduce((sum: number, t: any) => sum + (t.evaluation.communicationClarity ?? 0), 0) / turnsWithEval.length)
      : 0;
    const baseStruct = hasEvaluations && answeredTurnCount > 0
      ? Math.round(turnsWithEval.reduce((sum: number, t: any) => sum + (t.evaluation.answerStructure ?? 0), 0) / turnsWithEval.length)
      : 0;
    const baseRel = hasEvaluations && answeredTurnCount > 0
      ? Math.round(turnsWithEval.reduce((sum: number, t: any) => sum + (t.evaluation.relevance ?? baseTech), 0) / turnsWithEval.length)
      : 0;
    const basePs = hasEvaluations && answeredTurnCount > 0
      ? Math.round(turnsWithEval.reduce((sum: number, t: any) => sum + (t.evaluation.problemSolving ?? baseTech), 0) / turnsWithEval.length)
      : 0;
    const baseComp = hasEvaluations && answeredTurnCount > 0
      ? Math.round(turnsWithEval.reduce((sum: number, t: any) => sum + (t.evaluation.completeness ?? baseTech), 0) / turnsWithEval.length)
      : 0;
    const baseConfidence = 0;

    // 100-mark canonical rubric calculated server-side (zero marks when no questions answered)
    const fallbackRubric = computeInterviewRubricBreakdown({
      technicalAccuracyPct: baseTech,
      completenessPct: baseComp,
      problemSolvingPct: basePs,
      communicationPct: baseComm,
      relevancePct: baseRel,
      answeredQuestionsCount: answeredTurnCount,
    });
    const baseOverall = fallbackRubric.totalScore;

    const firstEvidence = turnsWithEval.find((t: any) => t.evaluation?.evidenceQuote)?.evaluation?.evidenceQuote
      || (questionTurns.length > 0 ? 'No stored evidence-based evaluation was available.' : 'No candidate answers were recorded.');
    const firstImprovement = turnsWithEval.find((t: any) => t.evaluation?.feedbackImprovement || t.evaluation?.constructiveImprovement)?.evaluation?.feedbackImprovement
      || turnsWithEval.find((t: any) => t.evaluation?.constructiveImprovement)?.evaluation?.constructiveImprovement
      || 'Complete an evaluated interview turn to receive targeted improvement guidance.';
    const accumulatedTips = Array.from(new Set(turnsWithEval.flatMap((t: any) => t.evaluation?.actionableSuggestions || []))).slice(0, 3);
    const strongAreas = hasEvaluations
      ? [
          baseTech >= 70 ? 'Technical Accuracy' : '',
          baseComm >= 70 ? 'Communication' : '',
          baseStruct >= 70 ? 'Answer Structure' : '',
        ].filter(Boolean)
      : [];
    const weakAreas = hasEvaluations
      ? [
          baseTech < 60 ? 'Technical Accuracy' : '',
          baseComm < 60 ? 'Communication' : '',
          baseStruct < 60 ? 'Answer Structure' : '',
        ].filter(Boolean)
      : [];

    const fallbackReport: PrismFinalReport = {
      overallScore: baseOverall,
      communication: {
        score: baseComm,
        evidence: firstEvidence,
        howToImprove: 'Provide more structured framing before detailing technical points.',
      },
      technicalAccuracy: {
        score: baseTech,
        evidence: firstEvidence,
        howToImprove: firstImprovement,
      },
      structure: {
        score: baseStruct,
        evidence: firstEvidence,
        howToImprove: 'Use the STAR technique for behavioral answers and state complexity upfront.',
      },
      estimatedConfidence: {
        score: baseConfidence,
        evidence: 'Not estimated: stored interview data does not include timing or vocal-delivery signals.',
        howToImprove: 'Save response timing and speech-delivery signals to support a confidence estimate.',
      },
      strongAreas,
      weakAreas,
      recommendations: accumulatedTips.length > 0 ? accumulatedTips : hasEvaluations ? [
        'Review core fundamentals in the Practice Hub before your next session.',
        'Practice aloud to build fluent phrasing under countdown pressure.',
      ] : ['Complete an interview session to receive personalized recommendations.'],
      questionEvaluations: questionTurns.map((qt, idx) => {
        const isEmpty = isEmptyOrSkippedAnswer(qt.aText);
        const matchingDbTurn = turnsWithEval.find((t: any) => t.turnIndex === idx || t.questionText === qt.qText);
        const bankModelAnswer = INTERVIEW_QUESTION_BANK.find((item) => item.questionText === qt.qText)?.modelAnswer;
        const knowledgeEvidence = Array.isArray(matchingDbTurn?.evaluation?.knowledgeEvidence)
          ? matchingDbTurn.evaluation.knowledgeEvidence
          : [];
        const referenceAnswer = knowledgeEvidence.length > 0
          ? knowledgeEvidence.map((source: any) => `${source.documentTitle || 'Retrieved source'}: ${String(source.content || '').slice(0, 1000)}`).join('\n\n')
          : '';
        return {
          questionId: qt.qId,
          questionText: qt.qText,
          studentAnswer: qt.aText,
          category: qt.category,
          // Strictly 0 marks for empty/unanswered/skipped questions
          score: isEmpty ? 0 : (matchingDbTurn ? matchingDbTurn.evaluation.overallScore : 0),
          feedback: isEmpty
            ? 'No answer submitted for this question (0 marks awarded).'
            : (matchingDbTurn?.evaluation?.feedbackImprovement
              || matchingDbTurn?.evaluation?.constructiveImprovement
              || matchingDbTurn?.evaluation?.feedbackGood
              || 'No stored evaluation was available for this answer.'),
          modelAnswer: bankModelAnswer
            || (referenceAnswer
              ? `Source-grounded reference (not a complete model answer):\n${referenceAnswer}`
              : 'No verified model answer is available for this question.'),
        };
      }),
      totalTurns: questionTurns.length,
      completedAt: new Date().toISOString(),
      rubricVersion: CENTRAL_RUBRIC_VERSION,
      rubricBreakdown: fallbackRubric,
      readinessLevel: baseOverall >= 75 ? 'Placement Ready' : baseOverall >= 50 ? 'Developing' : 'Needs Foundation',
      evaluationStatus: 'EVALUATED',
    };

    let evaluationResult = fallbackReport;
    if (answeredTurnCount > 0) {
      try {
        const aiGenerated = await Promise.race([
          generatePrismJSON<PrismFinalReport>({
            systemPrompt: 'You are the PRISM Senior Technical Interview Evaluator. Evaluate strictly with evidence-based scoring and per-question model answers.',
            userPrompt: evalPrompt,
          }),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 3500)),
        ]);

        if (aiGenerated && typeof aiGenerated.technicalAccuracy?.score === 'number') {
          const generatedQuestions = aiGenerated.questionEvaluations || [];
          const mappedQuestions = fallbackReport.questionEvaluations.map((fallbackQuestion) => {
            if (isEmptyOrSkippedAnswer(fallbackQuestion.studentAnswer)) {
              return { ...fallbackQuestion, score: 0 };
            }
            const generatedQuestion = generatedQuestions.find((item) =>
              item.questionId === fallbackQuestion.questionId || item.questionText === fallbackQuestion.questionText
            );
            const rawQScore = typeof generatedQuestion?.score === 'number'
              ? Math.max(0, Math.min(100, Math.round(generatedQuestion.score)))
              : fallbackQuestion.score;
            return {
              ...fallbackQuestion,
              score: rawQScore,
              feedback: generatedQuestion?.feedback || fallbackQuestion.feedback,
            };
          });

          const aiRubric = computeInterviewRubricBreakdown({
            technicalAccuracyPct: Math.max(0, Math.min(100, aiGenerated.technicalAccuracy?.score ?? baseTech)),
            completenessPct: Math.max(0, Math.min(100, mappedQuestions.reduce((s, q) => s + q.score, 0) / Math.max(1, answeredTurnCount))),
            problemSolvingPct: Math.max(0, Math.min(100, aiGenerated.structure?.score ?? baseStruct)),
            communicationPct: Math.max(0, Math.min(100, aiGenerated.communication?.score ?? baseComm)),
            relevancePct: Math.max(0, Math.min(100, baseRel || aiGenerated.technicalAccuracy?.score || 0)),
            answeredQuestionsCount: answeredTurnCount,
          });

          evaluationResult = {
            ...aiGenerated,
            overallScore: aiRubric.totalScore,
            rubricVersion: CENTRAL_RUBRIC_VERSION,
            rubricBreakdown: aiRubric,
            readinessLevel: aiRubric.totalScore >= 75 ? 'Placement Ready' : aiRubric.totalScore >= 50 ? 'Developing' : 'Needs Foundation',
            evaluationStatus: 'EVALUATED',
            totalTurns: questionTurns.length,
            completedAt: new Date().toISOString(),
            questionEvaluations: mappedQuestions,
          };
        }
      } catch (err) {
        console.warn('[Interview Finish API] AI evaluation fallback triggered:', err);
      }
    }

    // 4. Compute Historical Comparison
    const scoreTrend = previousSessions.map((s) => ({
      date: new Date(s.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
      score: s.overall_score || 0,
      role: s.target_role,
    }));

    const lastScore = previousSessions.length > 0 ? previousSessions[0].overall_score : null;
    const changeFromLast = lastScore !== null ? evaluationResult.overallScore - lastScore : 0;

    evaluationResult.previousAttemptsComparison = {
      attemptCount: previousSessions.length + 1,
      scoreTrend,
      changeFromLast,
    };

    // 5. Update Database Record in SQLite
    try {
      practiceDb.updateInterviewSession(sessionId, {
        status: 'Completed',
        dialogState: 'COMPLETED',
        overallScore: evaluationResult.overallScore,
        communicationScore: evaluationResult.communication.score,
        technicalAccuracyScore: evaluationResult.technicalAccuracy.score,
        structureScore: evaluationResult.structure.score,
        confidenceScore: evaluationResult.estimatedConfidence.score,
        feedbackSummary: evaluationResult,
        transcript: questionTurns,
        completedAt: new Date().toISOString(),
      });
    } catch (dbErr) {
      console.warn('[InterviewFinish] SQLite update warning:', dbErr);
    }

    // 6. Best effort Supabase sync scoped cleanly to user_id
    try {
      const supabase = await createClient();
      await supabase
        .from('interview_sessions')
        .update({
          status: 'Completed',
          overall_score: evaluationResult.overallScore,
          communication_score: evaluationResult.communication.score,
          technical_accuracy_score: evaluationResult.technicalAccuracy.score,
          structure_score: evaluationResult.structure.score,
          confidence_score: evaluationResult.estimatedConfidence.score,
          feedback_summary: JSON.stringify({
            rubricVersion: evaluationResult.rubricVersion,
            rubricBreakdown: evaluationResult.rubricBreakdown,
            readinessLevel: evaluationResult.readinessLevel,
            communication: evaluationResult.communication,
            technicalAccuracy: evaluationResult.technicalAccuracy,
            structure: evaluationResult.structure,
            estimatedConfidence: evaluationResult.estimatedConfidence,
            modelAnswers: evaluationResult.questionEvaluations,
            recommendations: evaluationResult.recommendations,
          }),
          session_history: questionTurns,
        })
        .eq('id', sessionId)
        .eq('user_id', userId);
    } catch {}

    return NextResponse.json({
      report: evaluationResult,
      sessionId,
    });
  } catch (err) {
    console.error('[Interview Finish API] Fatal error:', err);
    return NextResponse.json({ error: 'Failed to finalize interview evaluation' }, { status: 500 });
  }
}
