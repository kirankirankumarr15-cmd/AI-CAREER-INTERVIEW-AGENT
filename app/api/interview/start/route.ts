/**
 * /api/interview/start
 *
 * Initialises a new interview session in Supabase and returns the
 * interviewer's opening greeting. The AI ALWAYS speaks first.
 *
 * POST body (zod-validated):
 *   targetRole, interviewType, difficulty, mode, companyName?,
 *   profile, projects, isFirstTimerMode?, panelConfig?
 *
 * Returns:
 *   { sessionId, greeting: TurnOutput }
 */

import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/utils/supabase/server';
import { getAuthenticatedUser } from '@/lib/auth/serverAuth';
import { practiceDb } from '@/lib/db/nodeDb';
import { computeGreeting } from '@/lib/ai/dialog-manager';
import { buildKnowledgeContext, retrieveKnowledge } from '@/lib/rag/knowledgeBase';
import type { InterviewType, InterviewDifficulty, InterviewMode } from '@/types';

export const runtime = 'nodejs';
export const maxDuration = 30;

const StartSchema = z.object({
  targetRole:       z.string().min(1).max(200),
  interviewType:    z.enum(['Technical','HR','Behavioral','DSA','Project','Full Interview','Company Simulation']),
  difficulty:       z.enum(['Beginner','Intermediate','Advanced']),
  mode:             z.enum(['Friendly','Professional','Strict','Pressure']),
  companyName:      z.string().max(200).optional(),
  experienceLevel:  z.enum(['Fresh Graduate', 'Junior (1-2 yrs)', 'Mid-Level (3+ yrs)']).optional().default('Fresh Graduate'),
  totalTurns:       z.number().int().min(3).max(20).default(6),
  language:         z.enum(['English', 'Kannada', 'Hindi']).optional().default('English'),
  answerMode:       z.enum(['voice', 'text']).optional().default('voice'),
  useResume:        z.boolean().optional().default(true),
  jobDescription:   z.string().max(4000).optional(),
  storeAudio:       z.boolean().optional().default(false),
  isFirstTimerMode: z.boolean().optional().default(false),
  sessionMode:      z.enum(['solo','panel','peer','first_timer']).optional().default('solo'),
  difficultyPolicy: z.enum(['FIXED','ADAPTIVE','CHALLENGE']).optional().default('ADAPTIVE'),
  panelConfig:      z.array(z.object({ name: z.string(), role: z.string() })).optional(),
  profile: z.object({
    id:         z.string(),
    fullName:   z.string(),
    cgpa:       z.number().optional(),
    college:    z.string().optional(),
    branch:     z.string().optional(),
    targetRole: z.string().optional(),
  }),
  projects: z.array(z.object({
    id:            z.string(),
    title:         z.string(),
    description:   z.string(),
    techStack:     z.array(z.string()),
    verificationStatus: z.string().optional(),
  })).optional().default([]),
});

export async function POST(req: Request) {
  const startMs = Date.now();

  try {
    const body = await req.json();
    const parsed = StartSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid request', details: parsed.error.flatten() }, { status: 400 });
    }

    const {
      targetRole, interviewType, difficulty, mode,
      companyName, experienceLevel, totalTurns, isFirstTimerMode, sessionMode,
      difficultyPolicy, language, answerMode, useResume, jobDescription, storeAudio,
      panelConfig, profile, projects,
    } = parsed.data;

    const effectiveDifficulty =
      difficultyPolicy === 'CHALLENGE'
        ? (difficulty === 'Beginner' ? 'Intermediate' : 'Advanced')
        : difficulty;

    const authUser = await getAuthenticatedUser();
    const userId = authUser?.id || profile.id || 'student-demo';

    // Determine panel interviewer name if panel mode
    const panelInterviewerName =
      sessionMode === 'panel' && panelConfig && panelConfig.length > 0
        ? panelConfig[0].name
        : undefined;

    // RAG retrieval for contextual greeting/questioning (non-blocking)
    let knowledgeContext = '';
    let knowledgeSources: any[] = [];
    try {
      const ragQuery = `${targetRole} ${interviewType} ${companyName || ''} ${effectiveDifficulty} interview preparation`.trim();
      const rag = await retrieveKnowledge({
        query: ragQuery,
        filters: { jobRole: targetRole, company: companyName || undefined },
        matchCount: 4,
        minSimilarity: 0.4,
        fallbackToUnfiltered: true,
        cacheQueryEmbedding: true,
        timeoutMs: 1800,
      });
      knowledgeSources = rag.results || [];
      knowledgeContext = buildKnowledgeContext(knowledgeSources);
    } catch (ragErr) {
      console.warn('[InterviewStart] RAG retrieval warning:', ragErr);
    }

    // Generate greeting (AI speaks first)
    const greeting = await computeGreeting(
      profile as Parameters<typeof computeGreeting>[0],
      projects as Parameters<typeof computeGreeting>[1],
      targetRole,
      interviewType as InterviewType,
      effectiveDifficulty as InterviewDifficulty,
      mode as InterviewMode,
      companyName,
      panelInterviewerName,
      isFirstTimerMode,
      knowledgeContext
    );

    // Calculate server-authoritative timer values
    const durationSeconds = (totalTurns <= 4 ? 10 : totalTurns <= 6 ? 15 : 20) * 60;
    const startedAt = new Date();
    const deadlineAt = new Date(startedAt.getTime() + durationSeconds * 1000);
    const sessionId = `interview_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

    // 1. Persistent disk storage via SQLite (guaranteed to work across restarts & offline)
    try {
      practiceDb.saveInterviewSession({
        id: sessionId,
        userId: userId,
        targetRole,
        interviewType,
        difficulty: effectiveDifficulty,
        mode,
        companyName,
        durationSeconds,
        startedAt: startedAt.toISOString(),
        deadlineAt: deadlineAt.toISOString(),
        dialogState: 'ASKING_QUESTION',
        currentQuestionNumber: 1,
        currentQuestion: greeting.questionText,
        questionsAsked: [greeting.questionText],
        topicsCovered: [greeting.category || 'Introduction'],
        difficultyPolicy,
        initialDifficulty: difficulty,
      });
      practiceDb.recordQuestionHistory({
        sessionId, userId, questionNumber: 1, questionText: greeting.questionText,
        topic: greeting.category || 'Introduction', difficulty: effectiveDifficulty, source: 'system',
      });

      practiceDb.saveInterviewTurn({
        sessionId,
        userId,
        turnIndex: 0,
        questionText: greeting.questionText,
        category: greeting.category,
      });

      practiceDb.saveInterviewMessage({
        sessionId,
        userId,
        speaker: 'ai',
        message: greeting.questionText,
        questionNumber: 1,
        metadata: { move: greeting.move, category: greeting.category },
      });
    } catch (dbErr) {
      console.warn('[InterviewStart] SQLite save warning:', dbErr);
    }

    // 2. Best-effort Supabase sync (bounded to 2s so startSession never stalls)
    try {
      const supabase = await createClient();
      await Promise.race([
        (async () => {
          await supabase.from('interview_sessions').insert({
            id: sessionId,
            user_id: userId,
            target_role: targetRole,
            interview_type: interviewType,
            difficulty,
            interviewer_mode: mode,
            company_name: companyName,
            status: 'In Progress',
            session_mode: sessionMode,
            panel_config: panelConfig ? JSON.stringify(panelConfig) : null,
            dialog_state: 'greeting',
            turn_count: 0,
            session_metadata: { totalTurns, isFirstTimerMode, experienceLevel, language, answerMode, useResume, storeAudio },
            role: targetRole,
            type: interviewType,
            language,
            answer_mode: answerMode,
            use_resume: useResume,
            job_description: jobDescription || null,
            store_audio: storeAudio,
            started_at: startedAt.toISOString(),
            deadline_at: deadlineAt.toISOString(),
            duration_seconds: durationSeconds,
          });
          await supabase.from('interview_turns').insert({
            session_id: sessionId,
            order_no: 1,
            kind: 'question',
            text: greeting.questionText,
          });
        })(),
        new Promise((resolve) => setTimeout(resolve, 2000)),
      ]);
    } catch {
      // Non-blocking fallback
    }

    return NextResponse.json({
      sessionId,
      greeting,
      startedAt: startedAt.toISOString(),
      deadlineAt: deadlineAt.toISOString(),
      durationSeconds,
      dialogState: 'ASKING_QUESTION',
      currentQuestionNumber: 1,
      questionsAsked: [greeting.questionText],
      topicsCovered: [greeting.category || 'Introduction'],
      difficulty: effectiveDifficulty,
      difficultyPolicy,
      initialDifficulty: difficulty,
      rag: {
        used: knowledgeSources.length > 0,
        sources: knowledgeSources.slice(0, 4).map((s: any) => ({
          documentTitle: s.documentTitle, topic: s.topic, category: s.category, sourceUrl: s.sourceUrl, similarity: s.similarity,
        })),
      },
    });
  } catch (err) {
    console.error('[/api/interview/start] Error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
