import 'server-only';
import crypto from 'crypto';
import { getSqliteDb } from '@/lib/db/nodeDb';

export type FeedbackType =
  | 'helpful'
  | 'not_helpful'
  | 'incorrect'
  | 'incomplete'
  | 'needs_simpler'
  | 'needs_example';

function ensureLearningTables() {
  const db = getSqliteDb();
  db.exec(`
    CREATE TABLE IF NOT EXISTS student_questions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      session_id TEXT NOT NULL,
      question_text TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'General',
      subject TEXT,
      topic TEXT,
      source_module TEXT NOT NULL DEFAULT 'interview',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS student_answers (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      session_id TEXT NOT NULL,
      question_id TEXT,
      student_answer TEXT NOT NULL,
      ai_answer TEXT,
      retrieved_references TEXT DEFAULT '[]',
      evaluation TEXT DEFAULT '{}',
      model_version TEXT,
      prompt_version TEXT,
      latency_ms INTEGER,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS conversation_sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      module TEXT NOT NULL DEFAULT 'interview',
      target_role TEXT,
      company TEXT,
      summary TEXT,
      preferred_language TEXT,
      consent_retention INTEGER NOT NULL DEFAULT 1,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS conversation_messages (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      speaker TEXT NOT NULL,
      message TEXT NOT NULL,
      topic TEXT,
      retrieved_chunk_ids TEXT DEFAULT '[]',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS answer_feedback (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      session_id TEXT,
      question_text TEXT NOT NULL,
      ai_answer TEXT NOT NULL,
      feedback_type TEXT NOT NULL,
      corrected_answer TEXT,
      subject TEXT,
      topic TEXT,
      verification_status TEXT NOT NULL DEFAULT 'pending_review',
      confidence_score REAL DEFAULT 0.5,
      reviewed_by TEXT,
      reviewed_at TEXT,
      content_hash TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS ai_learning_examples (
      id TEXT PRIMARY KEY,
      user_question TEXT NOT NULL,
      retrieved_context TEXT,
      expected_answer TEXT NOT NULL,
      corrected_answer TEXT,
      topic TEXT NOT NULL,
      difficulty TEXT NOT NULL DEFAULT 'Intermediate',
      source_references TEXT DEFAULT '[]',
      quality_score REAL NOT NULL DEFAULT 0.8,
      human_verified INTEGER NOT NULL DEFAULT 0,
      dataset_version TEXT NOT NULL DEFAULT 'v1',
      content_hash TEXT UNIQUE,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS ai_response_versions (
      id TEXT PRIMARY KEY,
      session_id TEXT,
      model_name TEXT NOT NULL,
      prompt_version TEXT NOT NULL,
      rag_used INTEGER NOT NULL DEFAULT 0,
      rag_chunk_count INTEGER NOT NULL DEFAULT 0,
      hallucination_risk TEXT DEFAULT 'low',
      source_support_score REAL DEFAULT 0,
      latency_ms INTEGER,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
  `);
}

export function scrubPII(text: string): string {
  return (text || '')
    .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g, '[EMAIL]')
    .replace(/\b(\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}\b/g, '[PHONE]')
    .trim();
}

export const learningStore = {
  recordInteraction(params: {
    userId: string;
    sessionId: string;
    questionText: string;
    studentAnswer: string;
    aiAnswer: string;
    category: string;
    subject?: string;
    topic?: string;
    retrievedReferences?: Array<{ documentTitle?: string; sourceUrl?: string; similarity?: number }>;
    evaluation?: Record<string, any>;
    modelVersion: string;
    promptVersion: string;
    latencyMs: number;
    sourceSupportScore?: number;
    hallucinationRisk?: 'low' | 'medium' | 'high';
  }) {
    ensureLearningTables();
    const db = getSqliteDb();
    const now = new Date().toISOString();
    const qId = crypto.randomUUID();
    const aId = crypto.randomUUID();

    db.prepare(`
      INSERT OR IGNORE INTO conversation_sessions (id, user_id, module, created_at, updated_at)
      VALUES (?, ?, 'interview', ?, ?)
    `).run(params.sessionId, params.userId, now, now);

    db.prepare(`
      INSERT INTO student_questions (id, user_id, session_id, question_text, category, subject, topic, source_module, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'interview', ?)
    `).run(qId, params.userId, params.sessionId, params.questionText, params.category, params.subject || params.category, params.topic || params.category, now);

    db.prepare(`
      INSERT INTO student_answers (
        id, user_id, session_id, question_id, student_answer, ai_answer,
        retrieved_references, evaluation, model_version, prompt_version, latency_ms, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      aId,
      params.userId,
      params.sessionId,
      qId,
      params.studentAnswer,
      params.aiAnswer,
      JSON.stringify(params.retrievedReferences || []),
      JSON.stringify(params.evaluation || {}),
      params.modelVersion,
      params.promptVersion,
      params.latencyMs,
      now
    );

    db.prepare(`
      INSERT INTO ai_response_versions (
        id, session_id, model_name, prompt_version, rag_used, rag_chunk_count,
        hallucination_risk, source_support_score, latency_ms, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      crypto.randomUUID(),
      params.sessionId,
      params.modelVersion,
      params.promptVersion,
      (params.retrievedReferences?.length || 0) > 0 ? 1 : 0,
      params.retrievedReferences?.length || 0,
      params.hallucinationRisk || 'low',
      params.sourceSupportScore ?? 0,
      params.latencyMs,
      now
    );

    return { questionId: qId, answerId: aId };
  },

  submitFeedback(params: {
    userId: string;
    sessionId?: string;
    questionText: string;
    aiAnswer: string;
    feedbackType: FeedbackType;
    correctedAnswer?: string;
    subject?: string;
    topic?: string;
  }) {
    ensureLearningTables();
    const db = getSqliteDb();
    const hash = crypto
      .createHash('sha256')
      .update(`${params.questionText.trim().toLowerCase()}|${params.feedbackType}|${(params.correctedAnswer || '').trim().toLowerCase()}`)
      .digest('hex');

    const dup = db.prepare('SELECT id, verification_status FROM answer_feedback WHERE content_hash = ?').get(hash) as any;
    if (dup) {
      return { duplicate: true, id: dup.id, verificationStatus: dup.verification_status };
    }

    const trimmedCorrection = (params.correctedAnswer || '').trim();
    // Quality check: reject spam/empty corrections from auto-promotion
    const isLowQualityCorrection = trimmedCorrection.length > 0 && trimmedCorrection.split(/\s+/).length < 3;
    const verificationStatus = isLowQualityCorrection
      ? 'rejected'
      : params.feedbackType === 'helpful'
      ? 'approved'
      : 'pending_review';

    const id = crypto.randomUUID();
    db.prepare(`
      INSERT INTO answer_feedback (
        id, user_id, session_id, question_text, ai_answer, feedback_type,
        corrected_answer, subject, topic, verification_status, confidence_score, content_hash, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      params.userId,
      params.sessionId || null,
      params.questionText,
      params.aiAnswer,
      params.feedbackType,
      trimmedCorrection || null,
      params.subject || 'General',
      params.topic || params.subject || 'General',
      verificationStatus,
      params.feedbackType === 'helpful' ? 0.85 : 0.4,
      hash,
      new Date().toISOString()
    );

    return { duplicate: false, id, verificationStatus };
  },

  reviewFeedback(params: {
    feedbackId: string;
    decision: 'approved' | 'rejected';
    reviewerId: string;
    expectedAnswerOverride?: string;
    difficulty?: string;
    datasetVersion?: string;
  }) {
    ensureLearningTables();
    const db = getSqliteDb();
    const row = db.prepare('SELECT * FROM answer_feedback WHERE id = ?').get(params.feedbackId) as any;
    if (!row) throw new Error('Feedback record not found');

    const now = new Date().toISOString();
    db.prepare(`
      UPDATE answer_feedback
      SET verification_status = ?, reviewed_by = ?, reviewed_at = ?
      WHERE id = ?
    `).run(params.decision, params.reviewerId, now, params.feedbackId);

    if (params.decision === 'approved') {
      const expected = scrubPII(params.expectedAnswerOverride || row.corrected_answer || row.ai_answer);
      const qClean = scrubPII(row.question_text);
      const hash = crypto.createHash('sha256').update(`${qClean.toLowerCase()}|${expected.toLowerCase()}`).digest('hex');

      db.prepare(`
        INSERT OR IGNORE INTO ai_learning_examples (
          id, user_question, retrieved_context, expected_answer, corrected_answer,
          topic, difficulty, source_references, quality_score, human_verified, dataset_version, content_hash, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0.92, 1, ?, ?, ?)
      `).run(
        crypto.randomUUID(),
        qClean,
        '',
        expected,
        row.corrected_answer ? scrubPII(row.corrected_answer) : null,
        row.topic || row.subject || 'General',
        params.difficulty || 'Intermediate',
        '[]',
        params.datasetVersion || 'v1',
        hash,
        now
      );
    }

    return { id: params.feedbackId, verificationStatus: params.decision };
  },

  exportFineTuningJsonl(options?: { datasetVersion?: string; verifiedOnly?: boolean }) {
    ensureLearningTables();
    const db = getSqliteDb();
    const verifiedOnly = options?.verifiedOnly !== false;
    let sql = 'SELECT * FROM ai_learning_examples WHERE 1=1';
    const args: any[] = [];
    if (verifiedOnly) {
      sql += ' AND human_verified = 1';
    }
    if (options?.datasetVersion) {
      sql += ' AND dataset_version = ?';
      args.push(options.datasetVersion);
    }
    sql += ' ORDER BY created_at DESC';

    const rows = db.prepare(sql).all(...args) as any[];
    const lines = rows.map((r) =>
      JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: r.retrieved_context
                  ? `Context:\n${scrubPII(r.retrieved_context)}\n\nQuestion: ${scrubPII(r.user_question)}`
                  : scrubPII(r.user_question),
              },
            ],
          },
          {
            role: 'model',
            parts: [{ text: scrubPII(r.corrected_answer || r.expected_answer) }],
          },
        ],
        metadata: {
          topic: r.topic,
          difficulty: r.difficulty,
          quality_score: r.quality_score,
          human_verified: Boolean(r.human_verified),
          dataset_version: r.dataset_version,
        },
      })
    );

    return {
      count: rows.length,
      datasetVersion: options?.datasetVersion || 'v1',
      format: 'gemini_supervised_jsonl',
      jsonl: lines.join('\n'),
    };
  },

  getEvaluationMetrics() {
    ensureLearningTables();
    const db = getSqliteDb();
    const totalQuestions = (db.prepare('SELECT COUNT(*) as c FROM student_questions').get() as any)?.c || 0;
    const totalAnswers = (db.prepare('SELECT COUNT(*) as c FROM student_answers').get() as any)?.c || 0;
    const helpfulCount = (db.prepare("SELECT COUNT(*) as c FROM answer_feedback WHERE feedback_type = 'helpful'").get() as any)?.c || 0;
    const negativeCount = (db.prepare("SELECT COUNT(*) as c FROM answer_feedback WHERE feedback_type != 'helpful'").get() as any)?.c || 0;
    const totalFeedback = helpfulCount + negativeCount;
    const avgLatency = Math.round((db.prepare('SELECT AVG(latency_ms) as a FROM ai_response_versions').get() as any)?.a || 0);
    const ragUsedCount = (db.prepare('SELECT COUNT(*) as c FROM ai_response_versions WHERE rag_used = 1').get() as any)?.c || 0;
    const versionCount = (db.prepare('SELECT COUNT(*) as c FROM ai_response_versions').get() as any)?.c || 0;
    const pendingFeedback = db
      .prepare("SELECT * FROM answer_feedback WHERE verification_status = 'pending_review' ORDER BY created_at DESC LIMIT 30")
      .all() as any[];
    const approvedExamplesCount = (db.prepare('SELECT COUNT(*) as c FROM ai_learning_examples WHERE human_verified = 1').get() as any)?.c || 0;
    const weakTopics = db
      .prepare("SELECT topic, COUNT(*) as issues FROM answer_feedback WHERE feedback_type IN ('incorrect','incomplete') GROUP BY topic ORDER BY issues DESC LIMIT 8")
      .all() as any[];
    const frequentlyIncorrectAnswers = db
      .prepare("SELECT question_text, topic, COUNT(*) as report_count FROM answer_feedback WHERE feedback_type = 'incorrect' GROUP BY question_text, topic ORDER BY report_count DESC LIMIT 6")
      .all() as any[];

    const refRows = db
      .prepare("SELECT retrieved_references FROM student_answers WHERE retrieved_references IS NOT NULL AND retrieved_references != '[]' ORDER BY created_at DESC LIMIT 200")
      .all() as Array<{ retrieved_references: string }>;
    const docCounts = new Map<string, { title: string; sourceUrl?: string; uses: number }>();
    for (const r of refRows) {
      try {
        const refs = JSON.parse(r.retrieved_references || '[]') as Array<{ documentTitle?: string; sourceUrl?: string }>;
        for (const ref of refs) {
          const title = ref.documentTitle || 'Knowledge Document';
          const prev = docCounts.get(title) || { title, sourceUrl: ref.sourceUrl, uses: 0 };
          prev.uses += 1;
          docCounts.set(title, prev);
        }
      } catch {}
    }
    const mostUsedKnowledgeResources = Array.from(docCounts.values())
      .sort((a, b) => b.uses - a.uses)
      .slice(0, 6);

    return {
      totalQuestions,
      totalAnswers,
      positiveFeedbackPct: totalFeedback > 0 ? Math.round((helpfulCount / totalFeedback) * 100) : 0,
      negativeFeedbackPct: totalFeedback > 0 ? Math.round((negativeCount / totalFeedback) * 100) : 0,
      retrievalSuccessRatePct: versionCount > 0 ? Math.round((ragUsedCount / versionCount) * 100) : 0,
      avgLatencyMs: avgLatency,
      approvedExamplesCount,
      pendingFeedback,
      topicsNeedingResources: weakTopics,
      frequentlyIncorrectAnswers,
      mostUsedKnowledgeResources,
    };
  },

  clearUserHistory(userId: string) {
    ensureLearningTables();
    const db = getSqliteDb();
    db.prepare('DELETE FROM conversation_messages WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM student_answers WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM student_questions WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM conversation_sessions WHERE user_id = ?').run(userId);
    return { cleared: true };
  },
};
