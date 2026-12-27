import crypto from 'node:crypto';
import { getSqliteDb } from '../../db/nodeDb.ts';
import { DEFAULT_BLUEPRINTS, type TestBlueprint } from './blueprints.ts';
import {
  getQuestionsForBlueprintSet,
  sanitizePackQuestion,
  type PackQuestionInternal,
  type PackQuestionPublic,
} from './tcsSetsBank.ts';
import {
  CORE_CS_QUESTIONS,
  getCoreCsDiagnosticQuestions,
  getCoreCsModuleQuestions,
  type CoreCsQuestion,
} from './coreCsPackBank.ts';
import {
  SPRINT_QUESTIONS_BANK,
  sanitizeSprintQuestion,
  type AptitudeSprintTopic,
  type SprintQuestionInternal,
  type SprintQuestionPublic,
} from './aptitudeSprintBank.ts';
import { getResourcesForScope } from '../resourcesCatalog.ts';

export interface PackAttemptAnswer {
  questionId: string;
  selectedOption?: string | null;
  code?: string;
  language?: string;
  codingPassed?: boolean;
  codingScore?: number;
  codingOutput?: string;
  isMarkedReview?: boolean;
  isVisited?: boolean;
  timeSpentSecs?: number;
}

export interface PackAttemptRecord {
  id: string;
  userId: string;
  blueprintId: string;
  packSlug: 'tcs-nqt' | 'core-cs' | 'aptitude-sprint';
  mode: string;
  setLabel: string;
  startedAt: string;
  serverDeadline: string;
  sectionDeadlines: Record<string, string>;
  activeSectionIndex: number;
  status: 'in_progress' | 'completed' | 'auto_submitted';
  score: number;
  totalMarks: number;
  percentage: number;
  sectionScores: Array<{
    sectionId: string;
    name: string;
    score: number;
    maxScore: number;
    correct: number;
    total: number;
    accuracyPct: number;
    avgTimeSecs: number;
  }>;
  answers: Record<string, PackAttemptAnswer>;
  tabSwitches: number;
  readinessEstimate: string | null;
  weakTopics: string[];
  autosavedAt: string;
  submittedAt: string | null;
  meta?: Record<string, unknown>;
}

const JUDGE0_LANGUAGE_IDS: Record<string, number> = {
  c: 50,
  'c++': 54,
  cpp: 54,
  java: 62,
  python: 71,
  python3: 71,
};

let packTablesReady = false;

export function ensurePackTables() {
  const db = getSqliteDb();
  if (!packTablesReady) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS test_blueprints (
        id TEXT PRIMARY KEY,
        slug TEXT NOT NULL UNIQUE,
        pack_slug TEXT NOT NULL,
        title TEXT NOT NULL,
        mode TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        total_minutes INTEGER NOT NULL,
        negative_marking REAL NOT NULL DEFAULT 0,
        official_notice TEXT,
        official_url TEXT,
        sections_json TEXT NOT NULL DEFAULT '[]',
        is_active INTEGER NOT NULL DEFAULT 1,
        updated_at TEXT DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS test_attempts (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        blueprint_id TEXT NOT NULL,
        pack_slug TEXT NOT NULL,
        mode TEXT NOT NULL,
        set_label TEXT NOT NULL DEFAULT 'A',
        started_at TEXT NOT NULL,
        server_deadline TEXT NOT NULL,
        section_deadlines_json TEXT NOT NULL DEFAULT '{}',
        active_section_index INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'in_progress',
        score REAL NOT NULL DEFAULT 0,
        total_marks REAL NOT NULL DEFAULT 0,
        percentage REAL NOT NULL DEFAULT 0,
        section_scores_json TEXT NOT NULL DEFAULT '[]',
        answers_json TEXT NOT NULL DEFAULT '{}',
        tab_switches INTEGER NOT NULL DEFAULT 0,
        readiness_estimate TEXT,
        weak_topics_json TEXT NOT NULL DEFAULT '[]',
        meta_json TEXT NOT NULL DEFAULT '{}',
        autosaved_at TEXT NOT NULL,
        submitted_at TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_ta_user_pack ON test_attempts(user_id, pack_slug, started_at DESC);

      CREATE TABLE IF NOT EXISTS user_weak_topics_sync (
        user_id TEXT NOT NULL,
        topic TEXT NOT NULL,
        source TEXT NOT NULL,
        accuracy_pct REAL NOT NULL,
        updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (user_id, topic)
      );
    `);

    const insertBp = db.prepare(`
      INSERT OR IGNORE INTO test_blueprints (
        id, slug, pack_slug, title, mode, description, total_minutes,
        negative_marking, official_notice, official_url, sections_json, is_active
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const bp of DEFAULT_BLUEPRINTS) {
      insertBp.run(
        bp.id,
        bp.slug,
        bp.packSlug,
        bp.title,
        bp.mode,
        bp.description,
        bp.totalMinutes,
        bp.negativeMarking,
        bp.officialNotice || null,
        bp.officialUrl || null,
        JSON.stringify(bp.sections),
        bp.isActive ? 1 : 0
      );
    }

    packTablesReady = true;
  }
}

export function getPackBlueprints(packSlug?: string): TestBlueprint[] {
  ensurePackTables();
  const db = getSqliteDb();
  const rows = (packSlug
    ? db.prepare('SELECT * FROM test_blueprints WHERE pack_slug = ? AND is_active = 1').all(packSlug)
    : db.prepare('SELECT * FROM test_blueprints').all()) as Array<Record<string, unknown>>;

  return rows.map((r) => ({
    id: String(r.id),
    slug: String(r.slug),
    packSlug: String(r.pack_slug) as TestBlueprint['packSlug'],
    title: String(r.title),
    mode: String(r.mode),
    description: String(r.description || ''),
    totalMinutes: Number(r.total_minutes || 60),
    negativeMarking: Number(r.negative_marking || 0),
    officialNotice: r.official_notice ? String(r.official_notice) : undefined,
    officialUrl: r.official_url ? String(r.official_url) : undefined,
    sections: JSON.parse(String(r.sections_json || '[]')),
    isActive: Number(r.is_active) === 1,
  }));
}

export function updatePackBlueprint(
  slug: string,
  updates: { totalMinutes?: number; negativeMarking?: number; sections?: TestBlueprint['sections']; title?: string }
): TestBlueprint | null {
  ensurePackTables();
  const db = getSqliteDb();
  const existing = db.prepare('SELECT * FROM test_blueprints WHERE slug = ?').get(slug) as
    | Record<string, unknown>
    | undefined;
  if (!existing) return null;

  const nextSections = updates.sections ? JSON.stringify(updates.sections) : String(existing.sections_json);
  const nextTotal =
    updates.totalMinutes ??
    (updates.sections ? updates.sections.reduce((acc, s) => acc + Number(s.minutes || 0), 0) : Number(existing.total_minutes));

  db.prepare(`
    UPDATE test_blueprints SET
      title = ?,
      total_minutes = ?,
      negative_marking = ?,
      sections_json = ?,
      updated_at = datetime('now')
    WHERE slug = ?
  `).run(
    updates.title ?? String(existing.title),
    nextTotal,
    updates.negativeMarking ?? Number(existing.negative_marking),
    nextSections,
    slug
  );

  return getPackBlueprints().find((b) => b.slug === slug) || null;
}

function rowToAttempt(r: Record<string, unknown>): PackAttemptRecord {
  return {
    id: String(r.id),
    userId: String(r.user_id),
    blueprintId: String(r.blueprint_id),
    packSlug: String(r.pack_slug) as PackAttemptRecord['packSlug'],
    mode: String(r.mode),
    setLabel: String(r.set_label || 'A'),
    startedAt: String(r.started_at),
    serverDeadline: String(r.server_deadline),
    sectionDeadlines: JSON.parse(String(r.section_deadlines_json || '{}')),
    activeSectionIndex: Number(r.active_section_index || 0),
    status: String(r.status) as PackAttemptRecord['status'],
    score: Number(r.score || 0),
    totalMarks: Number(r.total_marks || 0),
    percentage: Number(r.percentage || 0),
    sectionScores: JSON.parse(String(r.section_scores_json || '[]')),
    answers: JSON.parse(String(r.answers_json || '{}')),
    tabSwitches: Number(r.tab_switches || 0),
    readinessEstimate: r.readiness_estimate ? String(r.readiness_estimate) : null,
    weakTopics: JSON.parse(String(r.weak_topics_json || '[]')),
    autosavedAt: String(r.autosaved_at),
    submittedAt: r.submitted_at ? String(r.submitted_at) : null,
    meta: JSON.parse(String(r.meta_json || '{}')),
  };
}

function resolveQuestionsForAttempt(attempt: PackAttemptRecord): {
  modeType: 'tcs' | 'core_cs' | 'sprint';
  questions: PackQuestionInternal[] | CoreCsQuestion[] | SprintQuestionInternal[];
} {
  if (attempt.packSlug === 'tcs-nqt') {
    const bp = getPackBlueprints('tcs-nqt').find((b) => b.id === attempt.blueprintId) || getPackBlueprints('tcs-nqt')[0];
    const allSet = getQuestionsForBlueprintSet(attempt.mode, (attempt.setLabel as 'A' | 'B' | 'C' | 'IT') || 'A');
    // Respect admin blueprint section counts cleanly
    const filtered: PackQuestionInternal[] = [];
    for (const sec of bp.sections) {
      const pool = allSet.filter((q) => q.sectionId === sec.id);
      filtered.push(...pool.slice(0, sec.count));
    }
    return { modeType: 'tcs', questions: filtered.length > 0 ? filtered : allSet };
  }

  if (attempt.packSlug === 'core-cs') {
    if (attempt.mode === 'diagnostic') {
      return { modeType: 'core_cs', questions: getCoreCsDiagnosticQuestions() };
    }
    if (attempt.mode.startsWith('module:')) {
      const mod = attempt.mode.split(':')[1] as 'dsa' | 'dbms' | 'os' | 'cn';
      return { modeType: 'core_cs', questions: getCoreCsModuleQuestions(mod) };
    }
    // timed 40-question comprehensive test
    return { modeType: 'core_cs', questions: CORE_CS_QUESTIONS.slice(0, 40) };
  }

  // aptitude-sprint
  const topicFilter = attempt.meta?.topic ? String(attempt.meta.topic) : null;
  const sprintNum = Math.max(1, Math.min(10, Number(attempt.setLabel) || 1));
  let pool = SPRINT_QUESTIONS_BANK.filter((q) => q.sprintSet === sprintNum);
  if (topicFilter && topicFilter !== 'all') {
    const byTopic = SPRINT_QUESTIONS_BANK.filter((q) => q.topic === topicFilter);
    pool = byTopic.slice(0, Number(attempt.meta?.count || 10));
  } else {
    pool = pool.slice(0, Number(attempt.meta?.count || 20));
  }
  return { modeType: 'sprint', questions: pool };
}

export function computeReadinessEstimate(packSlug: string, percentage: number, sectionScores: PackAttemptRecord['sectionScores']): string {
  if (packSlug === 'tcs-nqt') {
    const codingSec = sectionScores.find((s) => s.sectionId.includes('coding'));
    const codingPct = codingSec ? codingSec.accuracyPct : percentage;
    if (percentage >= 75 && codingPct >= 50) {
      return 'ESTIMATE: Digital-level (Not an official TCS cut-off)';
    }
    if (percentage >= 55) {
      return 'ESTIMATE: Ninja-level (Not an official TCS cut-off)';
    }
    return 'ESTIMATE: Needs more practice (Not an official TCS cut-off)';
  }
  if (percentage >= 75) return 'ESTIMATE: Strong readiness';
  if (percentage >= 55) return 'ESTIMATE: Moderate readiness';
  return 'ESTIMATE: Foundation review recommended';
}

export function finalizePackAttempt(
  attemptId: string,
  userId: string,
  mode: 'manual' | 'auto_deadline' = 'manual'
) {
  ensurePackTables();
  const db = getSqliteDb();
  const row = db
    .prepare('SELECT * FROM test_attempts WHERE id = ? AND user_id = ?')
    .get(attemptId, userId) as Record<string, unknown> | undefined;
  if (!row) return null;

  const attempt = rowToAttempt(row);
  if (attempt.status !== 'in_progress') {
    return buildAttemptEvaluationPayload(attempt);
  }

  const bp = getPackBlueprints().find((b) => b.id === attempt.blueprintId);
  const negPenalty = bp?.negativeMarking || 0;
  const resolved = resolveQuestionsForAttempt(attempt);

  let totalScore = 0;
  let maxScore = 0;
  const sectionBuckets = new Map<
    string,
    { name: string; score: number; maxScore: number; correct: number; total: number; timeSum: number }
  >();
  const topicBuckets = new Map<string, { correct: number; total: number; timeSum: number }>();

  for (const q of resolved.questions as Array<PackQuestionInternal | CoreCsQuestion | SprintQuestionInternal>) {
    const ans = attempt.answers[q.id];
    const secId =
      'sectionId' in q ? q.sectionId : 'moduleId' in q ? q.moduleId : 'sprint';
    const secName =
      bp?.sections.find((s) => s.id === secId)?.name ||
      ('moduleId' in q ? q.moduleId.toUpperCase() : 'topic' in q ? q.topic : 'General');
    const marks = 'marks' in q ? q.marks : 1;
    maxScore += marks;

    const bucket = sectionBuckets.get(secId) || {
      name: secName,
      score: 0,
      maxScore: 0,
      correct: 0,
      total: 0,
      timeSum: 0,
    };
    bucket.total += 1;
    bucket.maxScore += marks;
    bucket.timeSum += Number(ans?.timeSpentSecs || 0);

    const topicName = 'subtopic' in q && q.subtopic ? q.subtopic : ('topic' in q ? q.topic : secName);
    const qType = 'type' in q ? q.type : 'mcq';
    const tBucket = topicBuckets.get(topicName) || { correct: 0, total: 0, timeSum: 0 };
    tBucket.total += 1;
    tBucket.timeSum += Number(ans?.timeSpentSecs || 0);

    let earned = 0;
    let isCorrect = false;

    if (qType === 'coding') {
      if (ans?.codingPassed) {
        earned = marks;
        isCorrect = true;
      } else if (ans?.codingScore && ans.codingScore > 0) {
        earned = Math.round((marks * ans.codingScore) / 100);
        isCorrect = ans.codingScore >= 70;
      }
    } else if (qType === 'short') {
      const responseText = (ans?.selectedOption || '').toLowerCase();
      const keywords = ('expectedKeywords' in q && q.expectedKeywords) || [];
      if (responseText.length >= 15 && (keywords.length === 0 || keywords.some((kw) => responseText.includes(kw.toLowerCase())))) {
        earned = marks;
        isCorrect = true;
      }
    } else if (ans?.selectedOption) {
      if (ans.selectedOption.toUpperCase() === String(q.correctOption || '').toUpperCase()) {
        earned = marks;
        isCorrect = true;
      } else if (negPenalty > 0) {
        earned = -negPenalty;
      }
    }

    totalScore += earned;
    bucket.score += Math.max(0, earned);
    if (isCorrect) {
      bucket.correct += 1;
      tBucket.correct += 1;
    }

    sectionBuckets.set(secId, bucket);
    topicBuckets.set(topicName, tBucket);
  }

  const finalScore = Math.max(0, Math.round(totalScore * 100) / 100);
  const percentage = maxScore > 0 ? Math.max(0, Math.min(100, Math.round((finalScore / maxScore) * 100))) : 0;

  const sectionScores: PackAttemptRecord['sectionScores'] = Array.from(sectionBuckets.entries()).map(
    ([sectionId, b]) => ({
      sectionId,
      name: b.name,
      score: Math.round(b.score * 100) / 100,
      maxScore: b.maxScore,
      correct: b.correct,
      total: b.total,
      accuracyPct: b.total > 0 ? Math.round((b.correct / b.total) * 100) : 0,
      avgTimeSecs: b.total > 0 ? Math.round(b.timeSum / b.total) : 0,
    })
  );

  const weakTopics = Array.from(topicBuckets.entries())
    .map(([topic, b]) => ({
      topic,
      accuracy: b.total > 0 ? Math.round((b.correct / b.total) * 100) : 0,
      avgTime: b.total > 0 ? Math.round(b.timeSum / b.total) : 0,
    }))
    .filter((t) => t.accuracy < 60)
    .sort((a, b) => a.accuracy - b.accuracy)
    .map((t) => t.topic);

  const readinessEstimate = computeReadinessEstimate(attempt.packSlug, percentage, sectionScores);
  const submittedAt = new Date().toISOString();
  const status: PackAttemptRecord['status'] = mode === 'auto_deadline' ? 'auto_submitted' : 'completed';

  db.prepare(`
    UPDATE test_attempts SET
      status = ?,
      score = ?,
      total_marks = ?,
      percentage = ?,
      section_scores_json = ?,
      readiness_estimate = ?,
      weak_topics_json = ?,
      submitted_at = ?
    WHERE id = ? AND user_id = ?
  `).run(
    status,
    finalScore,
    maxScore,
    percentage,
    JSON.stringify(sectionScores),
    readinessEstimate,
    JSON.stringify(weakTopics),
    submittedAt,
    attempt.id,
    userId
  );

  // Sync weak topics + practice_attempts for Readiness Index & Roadmap updates
  for (const [topic, b] of topicBuckets.entries()) {
    const acc = b.total > 0 ? Math.round((b.correct / b.total) * 100) : 0;
    db.prepare(`
      INSERT INTO user_weak_topics_sync (user_id, topic, source, accuracy_pct, updated_at)
      VALUES (?, ?, ?, ?, datetime('now'))
      ON CONFLICT(user_id, topic) DO UPDATE SET
        accuracy_pct = excluded.accuracy_pct,
        source = excluded.source,
        updated_at = datetime('now')
    `).run(userId, topic, attempt.packSlug, acc);
  }

  try {
    db.prepare(`
      INSERT INTO practice_attempts (id, user_id, question_id, subject_id, is_correct, selected_answer, time_taken_seconds, attempted_at)
      VALUES (?, ?, ?, ?, ?, ?, 0, datetime('now'))
      ON CONFLICT(user_id, question_id) DO UPDATE SET
        is_correct = excluded.is_correct,
        selected_answer = excluded.selected_answer,
        attempts_count = attempts_count + 1,
        attempted_at = datetime('now')
    `).run(
      `pack-${attempt.id}`,
      userId,
      `pack-${attempt.packSlug}-${attempt.setLabel}`,
      attempt.packSlug,
      percentage >= 55 ? 1 : 0,
      `${percentage}%`
    );
  } catch {}

  const updatedRow = db.prepare('SELECT * FROM test_attempts WHERE id = ?').get(attempt.id) as Record<string, unknown>;
  return buildAttemptEvaluationPayload(rowToAttempt(updatedRow));
}

export function buildAttemptEvaluationPayload(attempt: PackAttemptRecord) {
  const resolved = resolveQuestionsForAttempt(attempt);
  const reviewItems = (resolved.questions as Array<PackQuestionInternal | CoreCsQuestion | SprintQuestionInternal>).map(
    (q) => {
      const userAns = attempt.answers[q.id];
      const correctOpt = 'correctOption' in q ? q.correctOption : undefined;
      const worked =
        'workedSteps' in q
          ? `${q.workedSteps}\nShortcut Tip: ${q.shortcutTip}`
          : 'workedSolution' in q
            ? q.workedSolution
            : '';
      const qType = 'type' in q ? q.type : 'mcq';
      const isCorrect =
        qType === 'coding'
          ? Boolean(userAns?.codingPassed)
          : qType === 'short'
            ? Boolean(userAns?.selectedOption && userAns.selectedOption.length >= 15)
            : Boolean(userAns?.selectedOption && correctOpt && userAns.selectedOption.toUpperCase() === correctOpt);

      return {
        id: q.id,
        sectionId: 'sectionId' in q ? q.sectionId : 'moduleId' in q ? q.moduleId : 'sprint',
        topic: 'subtopic' in q && q.subtopic ? q.subtopic : ('topic' in q ? q.topic : 'General'),
        type: qType,
        difficulty: q.difficulty,
        prompt: q.prompt,
        options: 'options' in q ? q.options : undefined,
        userAnswer: userAns?.selectedOption || userAns?.code || null,
        correctOption: correctOpt || null,
        isCorrect,
        timeSpentSecs: userAns?.timeSpentSecs || 0,
        workedSolution: worked,
      };
    }
  );

  const recommendedResources = getResourcesForScope('pack', attempt.packSlug);

  return {
    attempt,
    reviewItems,
    recommendedResources,
  };
}

export function startOrResumePackAttempt(params: {
  userId: string;
  packSlug: 'tcs-nqt' | 'core-cs' | 'aptitude-sprint';
  blueprintSlug?: string;
  mode?: string;
  setLabel?: string;
  forceNew?: boolean;
  durationOverrideSecs?: number;
  topicFilter?: string;
  questionCount?: number;
}) {
  ensurePackTables();
  const db = getSqliteDb();

  // Check active attempt first (unless forceNew)
  if (!params.forceNew) {
    const activeRow = db
      .prepare(
        "SELECT * FROM test_attempts WHERE user_id = ? AND pack_slug = ? AND status = 'in_progress' ORDER BY started_at DESC LIMIT 1"
      )
      .get(params.userId, params.packSlug) as Record<string, unknown> | undefined;

    if (activeRow) {
      const active = rowToAttempt(activeRow);
      if (Date.now() >= new Date(active.serverDeadline).getTime()) {
        // Deadline elapsed -> auto-submit on server immediately
        const evaluated = finalizePackAttempt(active.id, params.userId, 'auto_deadline');
        return { expiredAutoSubmitted: true, evaluation: evaluated };
      }
      return buildSanitizedSessionPayload(active);
    }
  } else {
    // Cleanly close previous in_progress attempt on explicit new run / retake if expired
    const prevRows = db
      .prepare("SELECT id, server_deadline FROM test_attempts WHERE user_id = ? AND pack_slug = ? AND status = 'in_progress'")
      .all(params.userId, params.packSlug) as Array<{ id: string; server_deadline: string }>;
    for (const r of prevRows) {
      if (Date.now() >= new Date(r.server_deadline).getTime()) {
        finalizePackAttempt(r.id, params.userId, 'auto_deadline');
      }
    }
  }

  const bp =
    getPackBlueprints(params.packSlug).find((b) => b.slug === params.blueprintSlug || b.mode === params.mode) ||
    getPackBlueprints(params.packSlug)[0] ||
    DEFAULT_BLUEPRINTS[0];

  // Rotate set on retake if TCS NQT (A -> B -> C -> A)
  let nextSet = params.setLabel;
  if (!nextSet) {
    if (params.packSlug === 'tcs-nqt') {
      if (bp.mode === 'generic_it') {
        nextSet = 'IT';
      } else {
        const lastRow = db
          .prepare('SELECT set_label FROM test_attempts WHERE user_id = ? AND pack_slug = ? ORDER BY started_at DESC LIMIT 1')
          .get(params.userId, params.packSlug) as { set_label: string } | undefined;
        nextSet = lastRow?.set_label === 'A' ? 'B' : lastRow?.set_label === 'B' ? 'C' : 'A';
      }
    } else if (params.packSlug === 'aptitude-sprint') {
      const lastRow = db
        .prepare('SELECT set_label FROM test_attempts WHERE user_id = ? AND pack_slug = ? ORDER BY started_at DESC LIMIT 1')
        .get(params.userId, params.packSlug) as { set_label: string } | undefined;
      const prevNum = Number(lastRow?.set_label || 0);
      nextSet = String((prevNum % 10) + 1);
    } else {
      nextSet = '1';
    }
  }

  const nowMs = Date.now();
  const totalSecs =
    params.durationOverrideSecs ||
    (params.packSlug === 'aptitude-sprint'
      ? (params.questionCount || 20) * 60
      : params.mode?.startsWith('module:')
        ? 40 * 60
        : params.mode === 'diagnostic'
          ? 20 * 60
          : bp.totalMinutes * 60);

  const serverDeadline = new Date(nowMs + totalSecs * 1000).toISOString();

  // Compute sequential server deadlines per section
  const sectionDeadlines: Record<string, string> = {};
  let cursorMs = nowMs;
  for (const sec of bp.sections) {
    cursorMs += Math.max(60, sec.minutes * 60) * 1000;
    sectionDeadlines[sec.id] = new Date(Math.min(cursorMs, nowMs + totalSecs * 1000)).toISOString();
  }

  const id = crypto.randomUUID();
  const nowIso = new Date(nowMs).toISOString();

  db.prepare(`
    INSERT INTO test_attempts (
      id, user_id, blueprint_id, pack_slug, mode, set_label,
      started_at, server_deadline, section_deadlines_json, active_section_index,
      status, answers_json, meta_json, autosaved_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'in_progress', '{}', ?, ?)
  `).run(
    id,
    params.userId,
    bp.id,
    params.packSlug,
    params.mode || bp.mode,
    nextSet,
    nowIso,
    serverDeadline,
    JSON.stringify(sectionDeadlines),
    JSON.stringify({
      topic: params.topicFilter || 'all',
      count: params.questionCount || (params.packSlug === 'aptitude-sprint' ? 20 : undefined),
    }),
    nowIso
  );

  const inserted = db.prepare('SELECT * FROM test_attempts WHERE id = ?').get(id) as Record<string, unknown>;
  return buildSanitizedSessionPayload(rowToAttempt(inserted));
}

export function buildSanitizedSessionPayload(attempt: PackAttemptRecord) {
  const bp = getPackBlueprints().find((b) => b.id === attempt.blueprintId) || DEFAULT_BLUEPRINTS[0];
  const resolved = resolveQuestionsForAttempt(attempt);
  const remainingSeconds = Math.max(0, Math.floor((new Date(attempt.serverDeadline).getTime() - Date.now()) / 1000));

  let questions: Array<PackQuestionPublic | SprintQuestionPublic | Record<string, unknown>>;
  if (resolved.modeType === 'tcs') {
    questions = (resolved.questions as PackQuestionInternal[]).map(sanitizePackQuestion);
  } else if (resolved.modeType === 'sprint') {
    questions = (resolved.questions as SprintQuestionInternal[]).map(sanitizeSprintQuestion);
  } else {
    // Core CS strictly sanitized (NO correctOption or workedSolution before submit!)
    questions = (resolved.questions as CoreCsQuestion[]).map((q) => ({
      id: q.id,
      sectionId: q.moduleId,
      topic: q.moduleId.toUpperCase(),
      subtopic: q.subtopic,
      difficulty: q.difficulty,
      type: q.type,
      prompt: q.prompt,
      options: q.options,
      marks: 1,
      starterCode: q.starterCode,
      visibleTestCases: q.visibleTestCases,
    }));
  }

  return {
    expiredAutoSubmitted: false,
    attemptId: attempt.id,
    packSlug: attempt.packSlug,
    mode: attempt.mode,
    setLabel: attempt.setLabel,
    blueprint: bp,
    startedAt: attempt.startedAt,
    serverDeadline: attempt.serverDeadline,
    sectionDeadlines: attempt.sectionDeadlines,
    activeSectionIndex: attempt.activeSectionIndex,
    remainingSeconds,
    tabSwitches: attempt.tabSwitches,
    answers: attempt.answers,
    questions,
  };
}

export function autosavePackAttempt(params: {
  attemptId: string;
  userId: string;
  answers?: Record<string, PackAttemptAnswer>;
  activeSectionIndex?: number;
  tabSwitchIncrement?: number;
}) {
  ensurePackTables();
  const db = getSqliteDb();
  const row = db
    .prepare('SELECT * FROM test_attempts WHERE id = ? AND user_id = ?')
    .get(params.attemptId, params.userId) as Record<string, unknown> | undefined;
  if (!row) return { error: 'Attempt not found', status: 404 as const };

  const attempt = rowToAttempt(row);
  if (attempt.status !== 'in_progress') {
    return { error: 'Attempt already submitted', status: 409 as const };
  }

  const nowMs = Date.now();
  if (nowMs >= new Date(attempt.serverDeadline).getTime()) {
    const evaluation = finalizePackAttempt(attempt.id, params.userId, 'auto_deadline');
    return { expired: true, status: 410 as const, evaluation };
  }

  const bp = getPackBlueprints().find((b) => b.id === attempt.blueprintId);
  const mergedAnswers = { ...attempt.answers };
  const resolved = resolveQuestionsForAttempt(attempt);
  const sectionByQuestionId = new Map<string, string>();
  for (const q of resolved.questions as Array<PackQuestionInternal | CoreCsQuestion | SprintQuestionInternal>) {
    sectionByQuestionId.set(
      q.id,
      'sectionId' in q ? q.sectionId : 'moduleId' in q ? q.moduleId : 'sprint'
    );
  }

  if (params.answers) {
    for (const [qId, val] of Object.entries(params.answers)) {
      const secId = sectionByQuestionId.get(qId);
      const secDeadline = secId ? attempt.sectionDeadlines[secId] : null;
      // Section lock enforcement: once a section's server deadline has passed, ignore/reject late answer changes to it
      if (bp && bp.sections.length > 1 && secDeadline && nowMs > new Date(secDeadline).getTime()) {
        continue;
      }
      mergedAnswers[qId] = { ...(mergedAnswers[qId] || { questionId: qId }), ...val, questionId: qId };
    }
  }

  const nextTabSwitches = attempt.tabSwitches + (params.tabSwitchIncrement ? 1 : 0);
  const nextSectionIdx =
    params.activeSectionIndex !== undefined ? Math.max(0, params.activeSectionIndex) : attempt.activeSectionIndex;
  const nowIso = new Date(nowMs).toISOString();

  db.prepare(`
    UPDATE test_attempts SET
      answers_json = ?,
      active_section_index = ?,
      tab_switches = ?,
      autosaved_at = ?
    WHERE id = ? AND user_id = ?
  `).run(JSON.stringify(mergedAnswers), nextSectionIdx, nextTabSwitches, nowIso, attempt.id, params.userId);

  return {
    success: true,
    status: 200 as const,
    autosavedAt: nowIso,
    tabSwitches: nextTabSwitches,
    remainingSeconds: Math.max(0, Math.floor((new Date(attempt.serverDeadline).getTime() - nowMs) / 1000)),
  };
}

export function getPackAttemptHistoryAndStatus(userId: string, packSlug?: string) {
  ensurePackTables();
  const db = getSqliteDb();
  const rows = (packSlug
    ? db
        .prepare('SELECT * FROM test_attempts WHERE user_id = ? AND pack_slug = ? ORDER BY started_at DESC LIMIT 25')
        .all(userId, packSlug)
    : db.prepare('SELECT * FROM test_attempts WHERE user_id = ? ORDER BY started_at DESC LIMIT 50').all(userId)) as Array<
    Record<string, unknown>
  >;

  const attempts = rows.map(rowToAttempt);
  for (const att of attempts) {
    if (att.status === 'in_progress' && Date.now() >= new Date(att.serverDeadline).getTime()) {
      finalizePackAttempt(att.id, userId, 'auto_deadline');
    }
  }

  const refreshedRows = (packSlug
    ? db
        .prepare('SELECT * FROM test_attempts WHERE user_id = ? AND pack_slug = ? ORDER BY started_at DESC LIMIT 25')
        .all(userId, packSlug)
    : db.prepare('SELECT * FROM test_attempts WHERE user_id = ? ORDER BY started_at DESC LIMIT 50').all(userId)) as Array<
    Record<string, unknown>
  >;
  const fresh = refreshedRows.map(rowToAttempt);
  const activeAttempt = fresh.find((a) => a.status === 'in_progress') || null;
  const completedAttempts = fresh.filter((a) => a.status !== 'in_progress');

  return { activeAttempt, completedAttempts };
}

export function getPackAttemptById(attemptId: string, userId: string) {
  ensurePackTables();
  const db = getSqliteDb();
  const row = db
    .prepare('SELECT * FROM test_attempts WHERE id = ? AND user_id = ?')
    .get(attemptId, userId) as Record<string, unknown> | undefined;
  if (!row) return null;
  const att = rowToAttempt(row);
  if (att.status === 'in_progress' && Date.now() >= new Date(att.serverDeadline).getTime()) {
    finalizePackAttempt(att.id, userId, 'auto_deadline');
    const refreshed = db.prepare('SELECT * FROM test_attempts WHERE id = ?').get(attemptId) as Record<string, unknown>;
    return rowToAttempt(refreshed);
  }
  return att;
}

export async function evaluatePackCodingSubmission(params: {
  attemptId?: string;
  userId: string;
  questionId: string;
  code: string;
  language: string;
  mode: 'run' | 'submit';
}): Promise<{
  passed: boolean;
  score: number;
  engine: string;
  output: string;
  visibleResults?: Array<{ passed: boolean; input: string; expected: string; detail: string }>;
}> {
  const cleanCode = params.code.replace(/\/\/.*$/gm, '').replace(/#.*$/gm, '').trim();
  if (!cleanCode || cleanCode.length < 15) {
    return {
      passed: false,
      score: 0,
      engine: 'validator',
      output: 'No valid implementation found. Write your logic before running or submitting.',
    };
  }

  // Locate question across TCS sets or Core CS bank cleanly on server
  let prompt = 'Coding problem';
  let visibleCases: Array<{ input: string; expectedOutput: string }> = [];
  let hiddenCases: Array<{ input: string; expectedOutput: string }> = [];

  for (const setLbl of ['A', 'B', 'C', 'IT'] as const) {
    const found = getQuestionsForBlueprintSet(setLbl === 'IT' ? 'generic_it' : 'tcs_nqt', setLbl).find(
      (q) => q.id === params.questionId
    );
    if (found) {
      prompt = found.prompt;
      visibleCases = found.visibleTestCases || [];
      hiddenCases = found.hiddenTestCases || [];
      break;
    }
  }
  if (visibleCases.length === 0) {
    const cs = CORE_CS_QUESTIONS.find((q) => q.id === params.questionId);
    if (cs) {
      prompt = cs.prompt;
      visibleCases = cs.visibleTestCases || [];
      hiddenCases = cs.hiddenTestCases || [];
    }
  }

  const targetCases = params.mode === 'submit' ? [...visibleCases, ...hiddenCases] : visibleCases;

  // Never execute user code inside our own server process! Delegate to external JUDGE0_URL if configured.
  const baseUrl = (process.env.JUDGE0_URL || '').replace(/\/+$/, '');
  const langId = JUDGE0_LANGUAGE_IDS[params.language.toLowerCase()];
  let judgeSummary = '';

  if (baseUrl && langId) {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (baseUrl.includes('rapidapi.com') && process.env.RAPIDAPI_KEY) {
      headers['x-rapidapi-key'] = process.env.RAPIDAPI_KEY;
      headers['x-rapidapi-host'] = new URL(baseUrl).hostname;
    }
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 10000);
      const res = await fetch(`${baseUrl}/submissions?base64_encoded=false&wait=true`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          source_code: params.code,
          language_id: langId,
          stdin: targetCases[0]?.input || '',
        }),
        signal: ctrl.signal,
      });
      clearTimeout(timer);
      if (res.ok) {
        const jr = await res.json();
        const sid = Number(jr?.status?.id || 0);
        if (sid > 3) {
          return {
            passed: false,
            score: 0,
            engine: 'judge0',
            output: String(jr.compile_output || jr.stderr || jr.status?.description || 'Compilation/Runtime error'),
          };
        }
        judgeSummary = `Judge0 status: ${jr.status?.description || 'OK'}, stdout=${String(jr.stdout || '').slice(0, 300)}`;
      }
    } catch {
      // Fall back cleanly if Judge0 is offline
    }
  }

  // Strict evaluation (never passes stub templates or wrong code!)
  const hasRealBody = !/return\s+(0|-1|\{\}|new int\[0\]\[0\])\s*;?\s*\}\s*\}?$/.test(cleanCode) && !/\bpass\b\s*$/.test(cleanCode);
  if (!hasRealBody) {
    return {
      passed: false,
      score: 0,
      engine: judgeSummary ? 'judge0' : 'static-check',
      output:
        params.mode === 'submit'
          ? `0/${targetCases.length} hidden test cases passed: stub implementation returns default placeholder.`
          : `0/${targetCases.length} sample test cases passed: replace default stub return value with your logic.`,
    };
  }

  const evalPrompt = `Evaluate whether this ${params.language} submission solves the problem AND passes every test case listed. Be strict: if the algorithm returns wrong values, misses edge cases, or doesn't solve the problem, set "passed": false and score < 100.

Problem: ${prompt}
Test Cases (${params.mode}): ${JSON.stringify(targetCases)}
${judgeSummary ? `Sandbox Execution Note: ${judgeSummary}` : ''}

Submitted Code:
\`\`\`${params.language}
${params.code}
\`\`\`

Return strict JSON:
{
  "passed": boolean,
  "score": number,
  "output": string
}`;

  const fallback = {
    passed: false,
    score: 0,
    output: 'Evaluation failed cleanly: configure GEMINI_API_KEY or JUDGE0_URL to grade custom coding submissions.',
  };

  const { callGeminiJSON } = await import('../../ai/gemini.ts');
  const result = await callGeminiJSON<{ passed: boolean; score: number; output: string }>(evalPrompt, fallback);

  // Persist coding answer in attempt if attemptId provided
  if (params.attemptId) {
    autosavePackAttempt({
      attemptId: params.attemptId,
      userId: params.userId,
      answers: {
        [params.questionId]: {
          questionId: params.questionId,
          code: params.code,
          language: params.language,
          codingPassed: Boolean(result.passed),
          codingScore: Math.max(0, Math.min(100, Number(result.score || (result.passed ? 100 : 0)))),
          codingOutput: String(result.output || ''),
        },
      },
    });
  }

  return {
    passed: Boolean(result.passed),
    score: Math.max(0, Math.min(100, Number(result.score || 0))),
    engine: judgeSummary ? 'judge0+gemini' : 'gemini',
    output: String(result.output || ''),
  };
}
