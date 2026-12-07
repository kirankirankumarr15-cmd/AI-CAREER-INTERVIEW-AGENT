import { practiceDb } from '@/lib/db/nodeDb';

export type AdaptiveDifficulty = 'Beginner' | 'Intermediate' | 'Advanced';
export type DifficultyPolicy = 'FIXED' | 'ADAPTIVE' | 'CHALLENGE';

export interface TopicPerformance {
  topic: string;
  attempts: number;
  averageScore: number;
  latestScore: number;
  trend: 'improving' | 'stable' | 'declining';
  level: 'strong' | 'average' | 'weak';
  lastScores: number[];
}

export interface DifficultyDecision {
  previousDifficulty: AdaptiveDifficulty;
  nextDifficulty: AdaptiveDifficulty;
  changed: boolean;
  reason: string;
  policy: DifficultyPolicy;
  cooldownActive: boolean;
  topic: string;
  topicAverage: number | null;
  recentScores: number[];
}

const ORDER: AdaptiveDifficulty[] = ['Beginner', 'Intermediate', 'Advanced'];

function clampDifficulty(d: string | undefined, fallback: AdaptiveDifficulty): AdaptiveDifficulty {
  if (d === 'Beginner' || d === 'Intermediate' || d === 'Advanced') return d;
  const u = (d || '').toUpperCase();
  if (u === 'EASY') return 'Beginner';
  if (u === 'MEDIUM') return 'Intermediate';
  if (u === 'HARD') return 'Advanced';
  return fallback;
}

function shiftDifficulty(current: AdaptiveDifficulty, delta: -1 | 1): AdaptiveDifficulty {
  const idx = ORDER.indexOf(current);
  return ORDER[Math.max(0, Math.min(ORDER.length - 1, idx + delta))];
}

export function normalizeTopic(category: string | undefined): string {
  const raw = (category || 'General').trim();
  if (!raw) return 'General';
  return raw.replace(/\s+/g, ' ').slice(0, 80);
}

export function getTopicPerformanceSummary(userId: string, sessionId?: string): {
  topics: TopicPerformance[];
  strongTopics: string[];
  weakTopics: string[];
  uncoveredTopics: string[];
} {
  const rows = practiceDb.getTopicPerformance(userId, sessionId);
  const topics: TopicPerformance[] = rows.map((r: any) => {
    const scores = Array.isArray(r.recentScores) ? r.recentScores.map(Number).filter((n: number) => Number.isFinite(n)) : [];
    const avg = r.averageScore ?? (scores.length ? scores.reduce((a: number, b: number) => a + b, 0) / scores.length : 0);
    const level = avg >= 75 ? 'strong' : avg < 50 ? 'weak' : 'average';
    let trend: 'improving' | 'stable' | 'declining' = 'stable';
    if (scores.length >= 3) {
      const last = scores[scores.length - 1];
      const prevAvg = (scores[scores.length - 2] + scores[scores.length - 3]) / 2;
      if (last - prevAvg >= 8) trend = 'improving';
      else if (prevAvg - last >= 8) trend = 'declining';
    }
    return {
      topic: r.topic,
      attempts: r.attempts ?? scores.length,
      averageScore: Math.round(avg),
      latestScore: scores[scores.length - 1] ?? Math.round(avg),
      trend,
      level,
      lastScores: scores.slice(-5),
    };
  });

  const strongTopics = topics.filter((t) => t.level === 'strong').map((t) => t.topic);
  const weakTopics = topics.filter((t) => t.level === 'weak').map((t) => t.topic);
  return { topics, strongTopics, weakTopics, uncoveredTopics: [] };
}

export function decideAdaptiveDifficulty(params: {
  userId: string;
  sessionId: string;
  topic: string;
  currentDifficulty: string;
  policy: DifficultyPolicy;
  latestEvaluationScore: number;
  evaluationConfidence?: 'low' | 'medium' | 'high';
  askedCountForTopic: number;
}): DifficultyDecision {
  const current = clampDifficulty(params.currentDifficulty, 'Intermediate');
  const policy = params.policy || 'ADAPTIVE';
  const topic = normalizeTopic(params.topic);

  if (policy !== 'ADAPTIVE') {
    const fixed = policy === 'CHALLENGE' ? (current === 'Beginner' ? 'Intermediate' : current) : current;
    return {
      previousDifficulty: current,
      nextDifficulty: fixed,
      changed: fixed !== current,
      reason: policy === 'CHALLENGE'
        ? 'Challenge mode: maintaining elevated difficulty unless adjusted by initial setup.'
        : 'Fixed difficulty mode: difficulty remains unchanged by policy.',
      policy,
      cooldownActive: false,
      topic,
      topicAverage: null,
      recentScores: [],
    };
  }

  const recent = practiceDb.getRecentTopicEvaluationScoresByCategory(params.userId, params.sessionId, topic, 3);
  const recentScores = recent.map((r: any) => Number(r.score)).filter((n: number) => Number.isFinite(n));
  const avg = recentScores.length ? recentScores.reduce((a, b) => a + b, 0) / recentScores.length : null;

  const lastChange = practiceDb.getLastDifficultyChange(params.sessionId);
  const turnsSinceChange = lastChange ? Math.max(0, params.askedCountForTopic - (lastChange.questionNumber ?? 0)) : 999;
  const cooldownActive = turnsSinceChange < 2; // cooldown: wait 2 topic questions after change

  let next = current;
  let reason = 'Maintaining difficulty: insufficient consistent evidence for change.';

  if (cooldownActive) {
    reason = 'Cooldown active after recent difficulty change; maintaining current difficulty.';
  } else if (recentScores.length < 3) {
    reason = 'Maintaining difficulty: need at least 3 valid evaluations for this topic.';
  } else if (params.evaluationConfidence === 'low') {
    reason = 'Maintaining difficulty: latest evaluation confidence is low.';
  } else {
    const allHigh = recentScores.every((s) => s >= 80);
    const allLow = recentScores.every((s) => s < 50);
    if (avg !== null && avg >= 80 && allHigh) {
      next = shiftDifficulty(current, 1);
      reason = next !== current
        ? `Increasing difficulty: last 3 ${topic} scores are consistently strong (avg ${avg.toFixed(1)}).`
        : 'Performance is strong, but difficulty is already at the highest level.';
    } else if (avg !== null && avg < 50 && allLow) {
      next = shiftDifficulty(current, -1);
      reason = next !== current
        ? `Decreasing difficulty: last 3 ${topic} scores are consistently low (avg ${avg.toFixed(1)}).`
        : 'Performance is weak, but difficulty is already at the lowest level.';
    } else if (avg !== null) {
      reason = `Maintaining difficulty: recent ${topic} average is ${avg.toFixed(1)} (mixed/average performance).`;
    }
  }

  return {
    previousDifficulty: current,
    nextDifficulty: next,
    changed: next !== current,
    reason,
    policy,
    cooldownActive,
    topic,
    topicAverage: avg !== null ? Math.round(avg * 10) / 10 : null,
    recentScores,
  };
}
