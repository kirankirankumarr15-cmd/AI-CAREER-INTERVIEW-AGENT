import 'server-only';
import { getSqliteDb } from '@/lib/db/nodeDb';

export interface StudentLongTermMemory {
  weakSubjects: string[];
  strongSubjects: string[];
  recentTopics: string[];
  recentQuestionsCount: number;
  averageScore: number | null;
  preferredLanguage?: string;
}

export function getStudentLongTermMemory(userId: string): StudentLongTermMemory {
  try {
    const db = getSqliteDb();
    const topicRows = db
      .prepare('SELECT topic, average_score, level FROM interview_topic_performance WHERE user_id = ? ORDER BY updated_at DESC LIMIT 20')
      .all(userId) as Array<{ topic: string; average_score: number; level: string }>;

    const weakSubjects = Array.from(
      new Set(topicRows.filter((r) => r.average_score < 65 || r.level === 'weak').map((r) => r.topic))
    ).slice(0, 5);

    const strongSubjects = Array.from(
      new Set(topicRows.filter((r) => r.average_score >= 78 || r.level === 'strong').map((r) => r.topic))
    ).slice(0, 5);

    const recentTopics = Array.from(new Set(topicRows.map((r) => r.topic))).slice(0, 6);

    const avgRow = db
      .prepare('SELECT AVG(average_score) as avg_score FROM interview_topic_performance WHERE user_id = ?')
      .get(userId) as { avg_score?: number } | undefined;

    let recentQuestionsCount = 0;
    try {
      const qRow = db
        .prepare('SELECT COUNT(*) as c FROM student_questions WHERE user_id = ?')
        .get(userId) as { c?: number } | undefined;
      recentQuestionsCount = qRow?.c || 0;
    } catch {}

    return {
      weakSubjects,
      strongSubjects,
      recentTopics,
      recentQuestionsCount,
      averageScore: avgRow?.avg_score ? Math.round(avgRow.avg_score) : null,
    };
  } catch {
    return {
      weakSubjects: [],
      strongSubjects: [],
      recentTopics: [],
      recentQuestionsCount: 0,
      averageScore: null,
    };
  }
}
