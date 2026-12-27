import type { Difficulty, Question } from './questions.ts';

export interface ArenaQuestionSubmission {
  questionId: string;
  questionTitle: string;
  category: string;
  subtopic: string;
  difficulty: Difficulty;
  status: 'todo' | 'attempted' | 'solved' | 'bookmarked';
  score: number;
  attempts: number;
  language?: string | null;
  lastAttemptAt: string;
}

export interface CategoryWeightedStats {
  category: string;
  skillScore: number;
  solvedCount: number;
  attemptedCount: number;
  totalCount: number;
  recentAccuracyPct: number;
  formulaDescription: string;
  weakSubtopics: Array<{ subtopic: string; avgScore: number; solved: number; total: number }>;
  subtopicBreakdown: Array<{ subtopic: string; solved: number; total: number }>;
  difficultyBreakdown: {
    Easy: { solved: number; total: number };
    Medium: { solved: number; total: number };
    Hard: { solved: number; total: number };
  };
}

export function difficultyWeight(diff: string): number {
  const norm = diff.trim().toLowerCase();
  if (norm === 'hard') return 3;
  if (norm === 'medium') return 2;
  return 1;
}

export function calculateWeightedSkillScore(
  questions: Question[],
  submissions: ArenaQuestionSubmission[]
): CategoryWeightedStats {
  const category = questions[0]?.category || 'oop';
  const byQid = new Map(submissions.map((s) => [s.questionId, s]));

  let totalWeight = 0;
  let solvedWeight = 0;
  let solvedCount = 0;
  let attemptedCount = 0;

  const subtopicMap = new Map<string, { total: number; solved: number; scores: number[] }>();
  const diffStats: CategoryWeightedStats['difficultyBreakdown'] = {
    Easy: { solved: 0, total: 0 },
    Medium: { solved: 0, total: 0 },
    Hard: { solved: 0, total: 0 },
  };

  for (const q of questions) {
    const w = difficultyWeight(q.difficulty);
    totalWeight += w;

    const diffKey: Difficulty = q.difficulty === 'Hard' || q.difficulty === 'Easy' ? q.difficulty : 'Medium';
    diffStats[diffKey].total += 1;

    const subName = q.subtopic || q.topic || 'General';
    const subBucket = subtopicMap.get(subName) || { total: 0, solved: 0, scores: [] };
    subBucket.total += 1;

    const sub = byQid.get(q.id);
    if (sub && sub.attempts > 0) {
      attemptedCount += 1;
      subBucket.scores.push(sub.score);
      if (sub.status === 'solved') {
        solvedCount += 1;
        diffStats[diffKey].solved += 1;
        const normalizedScore = Math.max(0.5, Math.min(1, (sub.score || 100) / 100));
        solvedWeight += w * normalizedScore;
        subBucket.solved += 1;
      }
    }

    subtopicMap.set(subName, subBucket);
  }

  const recentSubmissions = [...submissions]
    .filter((s) => s.attempts > 0)
    .sort((a, b) => new Date(b.lastAttemptAt).getTime() - new Date(a.lastAttemptAt).getTime())
    .slice(0, 10);

  const recentAccuracyPct =
    recentSubmissions.length > 0
      ? Math.round(recentSubmissions.reduce((acc, s) => acc + (s.score || 0), 0) / recentSubmissions.length)
      : 0;

  const weightedCoverage = totalWeight > 0 ? solvedWeight / totalWeight : 0;
  const skillScore =
    attemptedCount === 0
      ? 0
      : Math.min(100, Math.round((weightedCoverage * 0.7 + (recentAccuracyPct / 100) * 0.3) * 100));

  const subtopicBreakdown = Array.from(subtopicMap.entries()).map(([subtopic, s]) => ({
    subtopic,
    solved: s.solved,
    total: s.total,
  }));

  const weakSubtopics = Array.from(subtopicMap.entries())
    .map(([subtopic, s]) => ({
      subtopic,
      solved: s.solved,
      total: s.total,
      avgScore: s.scores.length > 0 ? Math.round(s.scores.reduce((a, b) => a + b, 0) / s.scores.length) : 0,
      hasAttempts: s.scores.length > 0,
    }))
    .filter((item) => item.hasAttempts && item.avgScore < 75)
    .sort((a, b) => a.avgScore - b.avgScore)
    .map(({ subtopic, avgScore, solved, total }) => ({ subtopic, avgScore, solved, total }));

  return {
    category,
    skillScore,
    solvedCount,
    attemptedCount,
    totalCount: questions.length,
    recentAccuracyPct,
    formulaDescription:
      '70% Weighted Solved Coverage (Easy=1x, Medium=2x, Hard=3x) + 30% Recent Accuracy (last 10 attempts).',
    weakSubtopics,
    subtopicBreakdown,
    difficultyBreakdown: diffStats,
  };
}

export function titleTokenSimilarity(a: string, b: string): number {
  const normA = new Set(
    a
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length > 2)
  );
  const normB = new Set(
    b
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length > 2)
  );
  if (normA.size === 0 || normB.size === 0) return 0;
  let intersect = 0;
  for (const t of normA) if (normB.has(t)) intersect++;
  return intersect / Math.max(normA.size, normB.size);
}
