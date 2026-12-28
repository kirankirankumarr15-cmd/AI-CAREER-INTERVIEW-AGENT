import { getSqliteDb } from '../db/nodeDb.ts';
import { allQuestions, type Difficulty, type Question } from './questions.ts';
import {
  getResourcesForSubtopic,
  OOP_STUDY_PLAN_14_DAYS,
  VERIFIED_OOP_RESOURCES,
  type StudyPlanDay,
  type StudyPlanRecord,
  type VerifiedResource,
} from './oopResourcesAndPlan.ts';
import { getHowToUseForScope, getResourcesForScope } from './resourcesCatalog.ts';

import {
  calculateWeightedSkillScore,
  difficultyWeight,
  titleTokenSimilarity,
  type ArenaQuestionSubmission,
  type CategoryWeightedStats,
} from './scoring.ts';

export {
  calculateWeightedSkillScore,
  difficultyWeight,
  titleTokenSimilarity,
  type ArenaQuestionSubmission,
  type CategoryWeightedStats,
};

let arenaTablesInitialized = false;

function ensureArenaTables() {
  const db = getSqliteDb();
  if (!arenaTablesInitialized) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS practice_arena_questions (
        id TEXT PRIMARY KEY,
        number INTEGER NOT NULL DEFAULT 1,
        category TEXT NOT NULL,
        topic TEXT NOT NULL,
        subtopic TEXT NOT NULL,
        title TEXT NOT NULL,
        slug TEXT NOT NULL,
        type TEXT NOT NULL DEFAULT 'conceptual',
        difficulty TEXT NOT NULL DEFAULT 'Medium',
        frequency_level TEXT NOT NULL DEFAULT 'medium',
        frequency_note TEXT NOT NULL DEFAULT '',
        description TEXT NOT NULL,
        examples_json TEXT NOT NULL DEFAULT '[]',
        constraints_json TEXT NOT NULL DEFAULT '[]',
        hints_json TEXT NOT NULL DEFAULT '[]',
        approach TEXT NOT NULL DEFAULT '',
        solution TEXT NOT NULL DEFAULT '',
        explanation TEXT NOT NULL DEFAULT '',
        key_points_json TEXT NOT NULL DEFAULT '[]',
        follow_ups_json TEXT NOT NULL DEFAULT '[]',
        expected_complexity TEXT NOT NULL DEFAULT '',
        code_samples_json TEXT NOT NULL DEFAULT '{}',
        starter_code_json TEXT NOT NULL DEFAULT '{}',
        resources_json TEXT NOT NULL DEFAULT '[]',
        tags_json TEXT NOT NULL DEFAULT '[]',
        role_relevance_json TEXT NOT NULL DEFAULT '[]',
        companies_json TEXT NOT NULL DEFAULT '["Commonly asked topic"]',
        points INTEGER NOT NULL DEFAULT 100,
        options_json TEXT NOT NULL DEFAULT '[]',
        correct_answer TEXT NOT NULL DEFAULT '',
        is_active INTEGER NOT NULL DEFAULT 1,
        ai_generated INTEGER NOT NULL DEFAULT 0,
        reviewed INTEGER NOT NULL DEFAULT 1,
        verified_by_solver INTEGER NOT NULL DEFAULT 1,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_paq_category ON practice_arena_questions(category);
      CREATE INDEX IF NOT EXISTS idx_paq_active_reviewed ON practice_arena_questions(category, is_active, reviewed, verified_by_solver);

      CREATE TABLE IF NOT EXISTS user_question_progress (
        user_id TEXT NOT NULL,
        question_id TEXT NOT NULL,
        category TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'todo',
        score INTEGER NOT NULL DEFAULT 0,
        attempts INTEGER NOT NULL DEFAULT 0,
        language TEXT,
        submitted_code TEXT,
        last_attempt_at TEXT DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (user_id, question_id)
      );
      CREATE INDEX IF NOT EXISTS idx_uqp_user_cat ON user_question_progress(user_id, category);

      CREATE TABLE IF NOT EXISTS practice_study_plan_progress (
        user_id TEXT NOT NULL,
        plan_id TEXT NOT NULL,
        day_number INTEGER NOT NULL,
        completed INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (user_id, plan_id, day_number)
      );
    `);
    try { db.exec('ALTER TABLE practice_arena_questions ADD COLUMN verified_by_solver INTEGER NOT NULL DEFAULT 1'); } catch {}
    arenaTablesInitialized = true;
  }

  // Upsert static baseline bank safely without overwriting admin edits to reviewed/is_active,
  // while ensuring OOP bank upgrades are present and accurate.
  const insertStmt = db.prepare(`
    INSERT INTO practice_arena_questions (
      id, number, category, topic, subtopic, title, slug, type, difficulty,
      frequency_level, frequency_note, description, examples_json, constraints_json,
      hints_json, approach, solution, explanation, key_points_json, follow_ups_json,
      expected_complexity, code_samples_json, starter_code_json, resources_json,
      tags_json, role_relevance_json, companies_json, points, options_json,
      correct_answer, is_active, ai_generated, reviewed
    ) VALUES (
      ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
    )
    ON CONFLICT(id) DO UPDATE SET
      number = CASE WHEN practice_arena_questions.ai_generated = 0 THEN excluded.number ELSE practice_arena_questions.number END,
      category = CASE WHEN practice_arena_questions.ai_generated = 0 THEN excluded.category ELSE practice_arena_questions.category END,
      topic = CASE WHEN practice_arena_questions.ai_generated = 0 THEN excluded.topic ELSE practice_arena_questions.topic END,
      subtopic = CASE WHEN practice_arena_questions.ai_generated = 0 THEN excluded.subtopic ELSE practice_arena_questions.subtopic END,
      title = CASE WHEN practice_arena_questions.ai_generated = 0 THEN excluded.title ELSE practice_arena_questions.title END,
      description = CASE WHEN practice_arena_questions.ai_generated = 0 THEN excluded.description ELSE practice_arena_questions.description END,
      hints_json = CASE WHEN practice_arena_questions.ai_generated = 0 THEN excluded.hints_json ELSE practice_arena_questions.hints_json END,
      approach = CASE WHEN practice_arena_questions.ai_generated = 0 THEN excluded.approach ELSE practice_arena_questions.approach END,
      solution = CASE WHEN practice_arena_questions.ai_generated = 0 THEN excluded.solution ELSE practice_arena_questions.solution END,
      explanation = CASE WHEN practice_arena_questions.ai_generated = 0 THEN excluded.explanation ELSE practice_arena_questions.explanation END,
      key_points_json = CASE WHEN practice_arena_questions.ai_generated = 0 THEN excluded.key_points_json ELSE practice_arena_questions.key_points_json END,
      follow_ups_json = CASE WHEN practice_arena_questions.ai_generated = 0 THEN excluded.follow_ups_json ELSE practice_arena_questions.follow_ups_json END,
      expected_complexity = CASE WHEN practice_arena_questions.ai_generated = 0 THEN excluded.expected_complexity ELSE practice_arena_questions.expected_complexity END,
      code_samples_json = CASE WHEN practice_arena_questions.ai_generated = 0 THEN excluded.code_samples_json ELSE practice_arena_questions.code_samples_json END,
      starter_code_json = CASE WHEN practice_arena_questions.ai_generated = 0 THEN excluded.starter_code_json ELSE practice_arena_questions.starter_code_json END,
      resources_json = CASE WHEN practice_arena_questions.ai_generated = 0 THEN excluded.resources_json ELSE practice_arena_questions.resources_json END,
      companies_json = CASE WHEN practice_arena_questions.ai_generated = 0 THEN excluded.companies_json ELSE practice_arena_questions.companies_json END
  `);

  const countRow = db.prepare('SELECT COUNT(*) as cnt FROM practice_arena_questions').get() as { cnt: number };
  const stubCountRow = db
    .prepare("SELECT COUNT(*) as cnt FROM practice_arena_questions WHERE id LIKE 'dsa-gen-%' OR id LIKE 'sd-gen-%'")
    .get() as { cnt: number };
  const webCountRow = db
    .prepare("SELECT COUNT(*) as cnt FROM practice_arena_questions WHERE category = 'web'")
    .get() as { cnt: number };

  if ((stubCountRow?.cnt || 0) > 0) {
    db.exec("DELETE FROM practice_arena_questions WHERE id LIKE 'dsa-gen-%' OR id LIKE 'sd-gen-%'");
  }

  if ((countRow?.cnt || 0) < allQuestions.length || (webCountRow?.cnt || 0) < 20) {
    for (const q of allQuestions) {
      const companies = ['Commonly asked topic'];
      const resources = q.resources || (q.category === 'oop' ? getResourcesForSubtopic(q.subtopic) : []);
      insertStmt.run(
        q.id,
        q.number,
        q.category,
        q.topic,
        q.subtopic || q.topic,
        q.title,
        q.slug,
        q.type,
        q.difficulty,
        q.frequencyLevel || 'medium',
        q.frequencyNote || '',
        q.description,
        JSON.stringify(q.examples || []),
        JSON.stringify(q.constraints || []),
        JSON.stringify(q.hints || []),
        q.approach || '',
        q.solution || '',
        q.explanation || '',
        JSON.stringify(q.keyPoints || []),
        JSON.stringify(q.followUps || []),
        q.expectedComplexity || '',
        JSON.stringify(q.codeSamples || {}),
        JSON.stringify(q.starterCode || {}),
        JSON.stringify(resources),
        JSON.stringify(q.tags || []),
        JSON.stringify(q.roleRelevance || []),
        JSON.stringify(companies),
        q.points || 100,
        JSON.stringify(q.options || []),
        q.correctAnswer || '',
        q.isActive === false ? 0 : 1,
        q.aiGenerated ? 1 : 0,
        q.reviewed === false ? 0 : 1
      );
    }
  }
}

function safeJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function rowToQuestion(row: Record<string, unknown>): Question {
  return {
    id: String(row.id),
    number: Number(row.number || 1),
    title: String(row.title),
    slug: String(row.slug),
    type: String(row.type || 'conceptual') as Question['type'],
    category: String(row.category),
    topic: String(row.topic),
    subtopic: String(row.subtopic || row.topic),
    difficulty: (String(row.difficulty || 'Medium') as Difficulty),
    description: String(row.description),
    examples: safeJson(String(row.examples_json || '[]'), []),
    constraints: safeJson(String(row.constraints_json || '[]'), []),
    hints: safeJson(String(row.hints_json || '[]'), []),
    approach: String(row.approach || '') || undefined,
    solution: String(row.solution || ''),
    explanation: String(row.explanation || ''),
    keyPoints: safeJson(String(row.key_points_json || '[]'), []),
    followUps: safeJson(String(row.follow_ups_json || '[]'), []),
    expectedComplexity: String(row.expected_complexity || '') || undefined,
    testCases: allQuestions.find((sq) => sq.id === String(row.id))?.testCases || [],
    referenceSolution: allQuestions.find((sq) => sq.id === String(row.id))?.referenceSolution,
    codeSamples: safeJson(String(row.code_samples_json || '{}'), {}),
    starterCode: safeJson(String(row.starter_code_json || '{}'), {}),
    resources: safeJson(String(row.resources_json || '[]'), []),
    tags: safeJson(String(row.tags_json || '[]'), []),
    roleRelevance: safeJson(String(row.role_relevance_json || '[]'), []),
    companies: safeJson(String(row.companies_json || '["Commonly asked topic"]'), ['Commonly asked topic']),
    frequencyLevel: String(row.frequency_level || 'medium') as Question['frequencyLevel'],
    frequencyNote: String(row.frequency_note || ''),
    points: Number(row.points || 100),
    options: safeJson(String(row.options_json || '[]'), []),
    correctAnswer: String(row.correct_answer || '') || undefined,
    isActive: Number(row.is_active) === 1,
    reviewed: Number(row.reviewed) === 1,
    verifiedBySolver: row.verified_by_solver === undefined ? true : Number(row.verified_by_solver) === 1,
    aiGenerated: Number(row.ai_generated) === 1,
  };
}

export function getArenaQuestionsForCategory(
  category: string,
  options: { includeUnreviewed?: boolean } = {}
): Question[] {
  ensureArenaTables();
  const db = getSqliteDb();
  const sql = options.includeUnreviewed
    ? 'SELECT * FROM practice_arena_questions WHERE category = ? ORDER BY number ASC, created_at ASC'
    : 'SELECT * FROM practice_arena_questions WHERE category = ? AND is_active = 1 AND reviewed = 1 AND verified_by_solver = 1 ORDER BY number ASC, created_at ASC';
  const rows = db.prepare(sql).all(category) as Record<string, unknown>[];
  return rows.map(rowToQuestion);
}

export function getArenaQuestionById(
  id: string,
  options: { includeUnreviewed?: boolean } = {}
): Question | null {
  ensureArenaTables();
  const db = getSqliteDb();
  const decoded = decodeURIComponent(id).trim();
  const sql = options.includeUnreviewed
    ? 'SELECT * FROM practice_arena_questions WHERE lower(id) = lower(?) OR lower(slug) = lower(?) LIMIT 1'
    : 'SELECT * FROM practice_arena_questions WHERE (lower(id) = lower(?) OR lower(slug) = lower(?)) AND is_active = 1 AND reviewed = 1 AND verified_by_solver = 1 LIMIT 1';
  const row = db.prepare(sql).get(decoded, decoded) as Record<string, unknown> | undefined;
  return row ? rowToQuestion(row) : null;
}

export function getLiveCategoryCounts(): Record<string, number> {
  ensureArenaTables();
  const db = getSqliteDb();
  const rows = db
    .prepare(
      'SELECT category, COUNT(*) as cnt FROM practice_arena_questions WHERE is_active = 1 AND reviewed = 1 AND verified_by_solver = 1 GROUP BY category'
    )
    .all() as Array<{ category: string; cnt: number }>;
  const map: Record<string, number> = {};
  for (const r of rows) map[r.category] = Number(r.cnt || 0);
  return map;
}

export function getUserSolvedCountsByCategory(userId: string): Record<string, number> {
  ensureArenaTables();
  const db = getSqliteDb();
  const rows = db
    .prepare(
      "SELECT category, COUNT(*) as cnt FROM user_question_progress WHERE user_id = ? AND status = 'solved' GROUP BY category"
    )
    .all(userId) as Array<{ category: string; cnt: number }>;
  const map: Record<string, number> = {};
  for (const r of rows) map[r.category] = Number(r.cnt || 0);
  return map;
}

// Scoring and similarity helpers imported from ./scoring

export function getUserSubmissionsForCategory(userId: string, category: string): ArenaQuestionSubmission[] {
  ensureArenaTables();
  const db = getSqliteDb();

  const rows = db
    .prepare(
      `
      SELECT u.question_id, u.category, u.status, u.score, u.attempts, u.language, u.last_attempt_at,
             q.title as question_title, q.subtopic, q.difficulty
      FROM user_question_progress u
      LEFT JOIN practice_arena_questions q ON u.question_id = q.id
      WHERE u.user_id = ? AND u.category = ?
      ORDER BY u.last_attempt_at DESC
    `
    )
    .all(userId, category) as Array<Record<string, unknown>>;

  return rows.map((r) => ({
    questionId: String(r.question_id),
    questionTitle: String(r.question_title || r.question_id),
    category: String(r.category || category),
    subtopic: String(r.subtopic || 'General'),
    difficulty: String(r.difficulty || 'Medium') as Difficulty,
    status: String(r.status || 'attempted') as ArenaQuestionSubmission['status'],
    score: Number(r.score || 0),
    attempts: Number(r.attempts || 1),
    language: r.language ? String(r.language) : null,
    lastAttemptAt: String(r.last_attempt_at || new Date().toISOString()),
  }));
}

export function recordArenaSubmission(params: {
  userId: string;
  questionId: string;
  category: string;
  passed: boolean;
  score: number;
  language?: string;
  submittedCode?: string;
}) {
  ensureArenaTables();
  const db = getSqliteDb();
  const status = params.passed ? 'solved' : 'attempted';
  const clampedScore = Math.max(0, Math.min(100, Math.round(params.score)));

  db.prepare(`
    INSERT INTO user_question_progress (
      user_id, question_id, category, status, score, attempts, language, submitted_code, last_attempt_at
    ) VALUES (?, ?, ?, ?, ?, 1, ?, ?, datetime('now'))
    ON CONFLICT(user_id, question_id) DO UPDATE SET
      status = CASE WHEN user_question_progress.status = 'solved' THEN 'solved' ELSE excluded.status END,
      score = MAX(user_question_progress.score, excluded.score),
      attempts = user_question_progress.attempts + 1,
      language = COALESCE(excluded.language, user_question_progress.language),
      submitted_code = COALESCE(excluded.submitted_code, user_question_progress.submitted_code),
      last_attempt_at = datetime('now')
  `).run(
    params.userId,
    params.questionId,
    params.category,
    status,
    clampedScore,
    params.language || null,
    params.submittedCode || null
  );

  const questions = getArenaQuestionsForCategory(params.category);
  const submissions = getUserSubmissionsForCategory(params.userId, params.category);
  const stats = calculateWeightedSkillScore(questions, submissions);
  return { submissions, stats };
}

export function getUserOverallPracticeAssessmentScore(userId: string): number | null {
  ensureArenaTables();
  const db = getSqliteDb();
  const rows = db
    .prepare('SELECT DISTINCT category FROM user_question_progress WHERE user_id = ?')
    .all(userId) as Array<{ category: string }>;
  if (rows.length === 0) return null;

  let sum = 0;
  let count = 0;
  for (const r of rows) {
    const qs = getArenaQuestionsForCategory(r.category);
    if (qs.length === 0) continue;
    const subs = getUserSubmissionsForCategory(userId, r.category);
    const stat = calculateWeightedSkillScore(qs, subs);
    if (stat.attemptedCount > 0) {
      sum += stat.skillScore;
      count += 1;
    }
  }
  return count > 0 ? Math.round(sum / count) : null;
}

export function getStudyPlanWithProgress(
  category: string,
  userId?: string | null
): {
  plan: StudyPlanRecord | null;
  completedDays: number[];
  recommendedDayNumbers: number[];
  weakSubtopics: Array<{ subtopic: string; avgScore: number }>;
  resources: VerifiedResource[];
  howToUse: string;
} {
  ensureArenaTables();
  const questions = getArenaQuestionsForCategory(category);
  const plan: StudyPlanRecord | null =
    category === 'oop'
      ? OOP_STUDY_PLAN_14_DAYS
      : questions.length > 0
        ? buildGenericStudyPlan(category, questions)
        : null;

  if (!plan) {
    return {
      plan: null,
      completedDays: [],
      recommendedDayNumbers: [],
      weakSubtopics: [],
      resources: [],
      howToUse: getHowToUseForScope(category),
    };
  }

  let completedDays: number[] = [];
  let weakSubtopics: Array<{ subtopic: string; avgScore: number }> = [];

  if (userId) {
    const db = getSqliteDb();
    const dayRows = db
      .prepare(
        'SELECT day_number FROM practice_study_plan_progress WHERE user_id = ? AND plan_id = ? AND completed = 1 ORDER BY day_number ASC'
      )
      .all(userId, plan.id) as Array<{ day_number: number }>;
    completedDays = dayRows.map((d) => Number(d.day_number));

    const subs = getUserSubmissionsForCategory(userId, category);
    const stats = calculateWeightedSkillScore(questions, subs);
    weakSubtopics = stats.weakSubtopics.map((w) => ({ subtopic: w.subtopic, avgScore: w.avgScore }));
  }

  const weakSet = new Set(weakSubtopics.map((w) => w.subtopic.toLowerCase()));
  const completedSet = new Set(completedDays);
  const recommendedDayNumbers = plan.days
    .filter((d) => !completedSet.has(d.day) && d.subtopics.some((s) => weakSet.has(s.toLowerCase())))
    .map((d) => d.day);

  const resources: VerifiedResource[] =
    category === 'oop'
      ? VERIFIED_OOP_RESOURCES.filter((r) => r.isActive)
      : getResourcesForScope('category', category).map((r) => ({
          id: r.id,
          category: r.scopeId,
          subtopic: r.subtopic,
          title: r.title,
          url: r.url,
          type: (r.type === 'official' ? 'docs' : r.type) as VerifiedResource['type'],
          isFree: r.isFree,
          lastCheckedAt: r.lastCheckedAt,
          isActive: r.isActive,
        }));

  return {
    plan,
    completedDays,
    recommendedDayNumbers,
    weakSubtopics,
    resources,
    howToUse: getHowToUseForScope(category),
  };
}

function buildGenericStudyPlan(category: string, questions: Question[]): StudyPlanRecord {
  const days: StudyPlanDay[] = [];
  const totalDays = Math.min(14, Math.max(1, Math.ceil(questions.length / 2)));
  const perDay = Math.ceil(questions.length / totalDays);
  for (let d = 1; d <= totalDays; d++) {
    const slice = questions.slice((d - 1) * perDay, d * perDay);
    const subtopics = Array.from(new Set(slice.map((q) => q.subtopic || q.topic)));
    days.push({
      day: d,
      title: `Day ${d}: ${subtopics[0] || category.toUpperCase()}`,
      focus: subtopics[0] || 'Core Practice',
      subtopics,
      questionIds: slice.map((q) => q.id),
      resourceIds: [],
      goal: `Complete ${slice.length} curated problem(s) in ${subtopics.join(', ')}.`,
    });
  }
  return {
    id: `plan-${category}-auto`,
    category,
    title: `${category.toUpperCase()} Guided Study Plan`,
    description: `Structured ${totalDays}-day progression across ${questions.length} active questions.`,
    days,
  };
}

export function toggleStudyPlanDay(params: {
  userId: string;
  planId: string;
  dayNumber: number;
  completed: boolean;
}) {
  ensureArenaTables();
  const db = getSqliteDb();
  db.prepare(`
    INSERT INTO practice_study_plan_progress (user_id, plan_id, day_number, completed, updated_at)
    VALUES (?, ?, ?, ?, datetime('now'))
    ON CONFLICT(user_id, plan_id, day_number) DO UPDATE SET
      completed = excluded.completed,
      updated_at = datetime('now')
  `).run(params.userId, params.planId, params.dayNumber, params.completed ? 1 : 0);

  const rows = db
    .prepare(
      'SELECT day_number FROM practice_study_plan_progress WHERE user_id = ? AND plan_id = ? AND completed = 1 ORDER BY day_number ASC'
    )
    .all(params.userId, params.planId) as Array<{ day_number: number }>;
  return rows.map((r) => Number(r.day_number));
}

export function listAdminPracticeQuestions(filters: {
  category?: string;
  status?: 'all' | 'pending' | 'approved' | 'disabled';
} = {}) {
  ensureArenaTables();
  const db = getSqliteDb();
  const clauses: string[] = [];
  const params: Array<string | number> = [];

  if (filters.category && filters.category !== 'all') {
    clauses.push('category = ?');
    params.push(filters.category);
  }
  if (filters.status === 'pending') {
    clauses.push('reviewed = 0');
  } else if (filters.status === 'approved') {
    clauses.push('reviewed = 1 AND is_active = 1');
  } else if (filters.status === 'disabled') {
    clauses.push('is_active = 0');
  }

  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = db
    .prepare(`SELECT * FROM practice_arena_questions ${where} ORDER BY reviewed ASC, category ASC, number ASC LIMIT 300`)
    .all(...params) as Record<string, unknown>[];

  return rows.map(rowToQuestion);
}

export function updateAdminPracticeQuestion(
  id: string,
  updates: {
    title?: string;
    description?: string;
    difficulty?: Difficulty;
    subtopic?: string;
    approach?: string;
    solution?: string;
    reviewed?: boolean;
    verifiedBySolver?: boolean;
    isActive?: boolean;
  }
) {
  ensureArenaTables();
  const db = getSqliteDb();
  const existing = db.prepare('SELECT * FROM practice_arena_questions WHERE id = ?').get(id) as
    | Record<string, unknown>
    | undefined;
  if (!existing) return null;

  db.prepare(`
    UPDATE practice_arena_questions SET
      title = ?,
      description = ?,
      difficulty = ?,
      subtopic = ?,
      approach = ?,
      solution = ?,
      reviewed = ?,
      verified_by_solver = ?,
      is_active = ?
    WHERE id = ?
  `).run(
    updates.title ?? existing.title,
    updates.description ?? existing.description,
    updates.difficulty ?? existing.difficulty,
    updates.subtopic ?? existing.subtopic,
    updates.approach ?? existing.approach,
    updates.solution ?? existing.solution,
    updates.reviewed === undefined ? existing.reviewed : updates.reviewed ? 1 : 0,
    updates.verifiedBySolver === undefined
      ? (existing.verified_by_solver ?? 1)
      : updates.verifiedBySolver
        ? 1
        : 0,
    updates.isActive === undefined ? existing.is_active : updates.isActive ? 1 : 0,
    id
  );

  return getArenaQuestionById(id, { includeUnreviewed: true });
}

// titleTokenSimilarity imported from ./scoring

export function insertGeneratedPracticeQuestions(questions: Question[]): {
  inserted: Question[];
  skippedDuplicates: string[];
} {
  ensureArenaTables();
  const db = getSqliteDb();
  const existingByCat = new Map<string, string[]>();
  const inserted: Question[] = [];
  const skippedDuplicates: string[] = [];

  const insertStmt = db.prepare(`
    INSERT INTO practice_arena_questions (
      id, number, category, topic, subtopic, title, slug, type, difficulty,
      frequency_level, frequency_note, description, examples_json, constraints_json,
      hints_json, approach, solution, explanation, key_points_json, follow_ups_json,
      expected_complexity, code_samples_json, starter_code_json, resources_json,
      tags_json, role_relevance_json, companies_json, points, options_json,
      correct_answer, is_active, ai_generated, reviewed, verified_by_solver
    ) VALUES (
      ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
    )
  `);

  for (const q of questions) {
    if (!existingByCat.has(q.category)) {
      const rows = db
        .prepare('SELECT title FROM practice_arena_questions WHERE category = ?')
        .all(q.category) as Array<{ title: string }>;
      existingByCat.set(
        q.category,
        rows.map((r) => r.title)
      );
    }

    const titles = existingByCat.get(q.category)!;
    const isDup = titles.some((t) => titleTokenSimilarity(t, q.title) >= 0.75 || t.toLowerCase() === q.title.toLowerCase());
    if (isDup) {
      skippedDuplicates.push(q.title);
      continue;
    }

    const maxNumRow = db
      .prepare('SELECT COALESCE(MAX(number), 0) as maxNum FROM practice_arena_questions WHERE category = ?')
      .get(q.category) as { maxNum: number };
    const nextNum = Number(maxNumRow?.maxNum || 0) + 1;

    const uid = q.id || `${q.category}-ai-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const slug = q.slug || `${q.category}-${q.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 50)}`;

    insertStmt.run(
      uid,
      nextNum,
      q.category,
      q.topic || q.subtopic,
      q.subtopic || q.topic,
      q.title,
      slug,
      q.type || 'conceptual',
      q.difficulty || 'Medium',
      q.frequencyLevel || 'medium',
      q.frequencyNote || 'AI-generated question pending human review.',
      q.description,
      JSON.stringify(q.examples || []),
      JSON.stringify(q.constraints || []),
      JSON.stringify(q.hints || []),
      q.approach || '',
      q.solution || '',
      q.explanation || '',
      JSON.stringify(q.keyPoints || []),
      JSON.stringify(q.followUps || []),
      q.expectedComplexity || '',
      JSON.stringify(q.codeSamples || {}),
      JSON.stringify(q.starterCode || {}),
      JSON.stringify(q.resources || []),
      JSON.stringify(q.tags || []),
      JSON.stringify(q.roleRelevance || []),
      JSON.stringify(['Commonly asked topic']),
      q.points || 100,
      JSON.stringify(q.options || []),
      q.correctAnswer || '',
      q.isActive === false ? 0 : 1,
      q.aiGenerated === false ? 0 : 1,
      q.reviewed ? 1 : 0,
      q.verifiedBySolver === false ? 0 : 1
    );

    titles.push(q.title);
    const saved = getArenaQuestionById(uid, { includeUnreviewed: true });
    if (saved) inserted.push(saved);
  }

  return { inserted, skippedDuplicates };
}
