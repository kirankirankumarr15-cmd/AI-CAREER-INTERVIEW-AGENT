import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/utils/supabase/server';
import { getAuthenticatedUser } from '@/lib/auth/serverAuth';
import { getSqliteDb } from '@/lib/db/nodeDb';
import { evaluateGroupDiscussionSubmission } from '@/lib/evaluation/centralEngine';

const FinishGDSchema = z.object({
  sessionId: z.string().min(1).max(200),
  topic: z.string().min(1).max(400),
  turns: z.array(
    z.object({
      speakerName: z.string().max(120),
      speakerRole: z.enum(['moderator', 'human', 'bot']),
      content: z.string().max(5000),
      turnIndex: z.number().int().min(0),
      inputMethod: z.enum(['voice', 'text', 'system']).optional(),
    })
  ),
  studentName: z.string().max(120).default('Student'),
  forceReevaluate: z.boolean().optional().default(false),
});

function ensureGdEvalTable() {
  const db = getSqliteDb();
  db.exec(`
    CREATE TABLE IF NOT EXISTS gd_evaluation_records (
      session_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      topic TEXT NOT NULL,
      overall_score INTEGER NOT NULL DEFAULT 0,
      evaluation_status TEXT NOT NULL DEFAULT 'EVALUATED',
      evaluation_json TEXT NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (session_id, user_id)
    );
  `);
  return db;
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => null);
    const parsed = FinishGDSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid payload', details: parsed.error.flatten() }, { status: 400 });
    }

    const { sessionId, topic, turns, studentName, forceReevaluate } = parsed.data;

    const supabase = await createClient();
    const { data: { user: sbUser } } = await supabase.auth.getUser();
    const authUser = sbUser
      ? { id: sbUser.id, email: sbUser.email }
      : await getAuthenticatedUser();

    if (!authUser) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }

    // Idempotent check: reuse verified cached evaluation if this session was already completed by this user
    if (!forceReevaluate) {
      try {
        const db = ensureGdEvalTable();
        const existing = db
          .prepare('SELECT evaluation_json FROM gd_evaluation_records WHERE session_id = ? AND user_id = ?')
          .get(sessionId, authUser.id) as { evaluation_json?: string } | undefined;
        if (existing?.evaluation_json) {
          return NextResponse.json({
            evaluation: JSON.parse(existing.evaluation_json),
            cached: true,
          });
        }
      } catch {}
    }

    // Evaluate strictly human turns with 6-category 100-mark GD rubric (0 marks if 0 student contributions)
    const evaluation = await evaluateGroupDiscussionSubmission({
      sessionId,
      topic,
      studentName,
      turns,
    });

    const isCompleted = evaluation.evaluationStatus === 'EVALUATED';

    // Persist locally in SQLite with composite (session_id, user_id) key
    try {
      const db = ensureGdEvalTable();
      db.prepare(
        `INSERT INTO gd_evaluation_records (session_id, user_id, topic, overall_score, evaluation_status, evaluation_json)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(session_id, user_id) DO UPDATE SET
           overall_score = excluded.overall_score,
           evaluation_status = excluded.evaluation_status,
           evaluation_json = excluded.evaluation_json`
      ).run(
        sessionId,
        authUser.id,
        topic,
        evaluation.overallScore,
        evaluation.evaluationStatus,
        JSON.stringify(evaluation)
      );
    } catch (dbErr) {
      console.warn('[GD Finish API] SQLite persistence warning:', dbErr);
    }

    // Persist to Supabase scoped strictly to user_id
    if (sbUser && isCompleted) {
      try {
        await supabase
          .from('gd_sessions')
          .update({
            status: 'completed',
            content_score: evaluation.contentScore,
            clarity_score: evaluation.clarityScore,
            initiative_score: evaluation.initiativeScore,
            listening_score: evaluation.listeningScore,
            overall_score: evaluation.overallScore,
            completed_at: new Date().toISOString(),
          })
          .eq('id', sessionId)
          .eq('user_id', sbUser.id);

        await supabase.from('gd_evaluations').upsert(
          {
            session_id: sessionId,
            user_id: sbUser.id,
            content_score: evaluation.contentScore,
            clarity_score: evaluation.clarityScore,
            initiative_score: evaluation.initiativeScore,
            listening_score: evaluation.listeningScore,
            overall_score: evaluation.overallScore,
            evidence_quotes: evaluation.evidenceQuotes,
            strengths: evaluation.strengths,
            improvement_tips: evaluation.improvementTips,
            model_contributions: evaluation.modelContributions,
          },
          { onConflict: 'session_id,user_id' }
        );
      } catch (sbErr) {
        console.warn('[GD Finish API] Supabase sync warning:', sbErr);
      }
    }

    return NextResponse.json({ evaluation });
  } catch (err) {
    console.error('[GD Finish API] Fatal error:', err);
    return NextResponse.json({ error: 'Failed to finalize Group Discussion evaluation' }, { status: 500 });
  }
}
