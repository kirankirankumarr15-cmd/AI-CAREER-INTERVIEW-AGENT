export type QuestionStatus = 'unanswered' | 'answered' | 'skipped';

export interface QuestionProgressRecord {
  questionKey: string;
  questionIndex: number;
  status: QuestionStatus;
  submittedAt?: string;
}

export interface InterviewProgressSummary {
  totalQuestions: number;
  answeredCount: number;
  skippedCount: number;
  unansweredCount: number;
  /** Answered progress = (answeredCount / totalQuestions) * 100, never incremented on display/skip/fail */
  answeredPercent: number;
}

export function buildQuestionKey(sessionId: string | null | undefined, turnIndex: number, questionId?: string | null): string {
  return `${sessionId || 'local'}::${questionId || `turn_${turnIndex}`}`;
}

export function computeInterviewProgress(
  totalQuestions: number,
  records: Record<string, QuestionProgressRecord>
): InterviewProgressSummary {
  const safeTotal = Math.max(1, totalQuestions);
  const values = Object.values(records);
  const answeredCount = values.filter((r) => r.status === 'answered').length;
  const skippedCount = values.filter((r) => r.status === 'skipped').length;
  const unansweredCount = Math.max(0, safeTotal - answeredCount - skippedCount);
  const answeredPercent = Math.min(100, Math.round((answeredCount / safeTotal) * 1000) / 10);

  return {
    totalQuestions: safeTotal,
    answeredCount,
    skippedCount,
    unansweredCount,
    answeredPercent,
  };
}
