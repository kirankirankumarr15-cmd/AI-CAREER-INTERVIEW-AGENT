import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getInterviewSession: vi.fn(),
  getInterviewTurns: vi.fn(),
  getUserInterviewSessions: vi.fn(),
  updateInterviewSession: vi.fn(),
  getAuthenticatedUser: vi.fn(),
  createClient: vi.fn(),
  generatePrismJSON: vi.fn(),
}));

vi.mock('@/lib/db/nodeDb', () => ({
  practiceDb: {
    getInterviewSession: mocks.getInterviewSession,
    getInterviewTurns: mocks.getInterviewTurns,
    getUserInterviewSessions: mocks.getUserInterviewSessions,
    updateInterviewSession: mocks.updateInterviewSession,
  },
}));
vi.mock('@/lib/auth/serverAuth', () => ({
  getAuthenticatedUser: mocks.getAuthenticatedUser,
}));
vi.mock('@/utils/supabase/server', () => ({
  createClient: mocks.createClient,
}));
vi.mock('@/lib/ai/claude', () => ({
  generatePrismJSON: mocks.generatePrismJSON,
}));

import { POST } from '@/app/api/interview/finish/route';

function finishRequest(body: Record<string, unknown> = { sessionId: 'finish-test-session' }) {
  return new Request('http://localhost/api/interview/finish', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('interview finish report grounding', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getAuthenticatedUser.mockResolvedValue(null);
    mocks.getInterviewSession.mockReturnValue({
      targetRole: 'Software Developer (SDE)',
      interviewType: 'Technical',
    });
    mocks.getUserInterviewSessions.mockReturnValue([]);
    mocks.createClient.mockResolvedValue({
      from: vi.fn(() => ({
        update: vi.fn(() => ({
          eq: vi.fn().mockResolvedValue({ error: null }),
        })),
      })),
    });
    mocks.generatePrismJSON.mockRejectedValue(new Error('AI evaluator unavailable'));
  });

  it('uses the stored transcript and declines to invent an unsupported model answer', async () => {
    mocks.getInterviewTurns.mockReturnValue([{
      id: 'stored-turn-0',
      turnIndex: 0,
      questionText: 'How would you design a custom service for this scenario?',
      category: 'System Design',
      studentAnswer: 'I would clarify requirements and choose a durable storage design.',
      evaluation: {
        overallScore: 68,
        technicalAccuracy: 65,
        communicationClarity: 72,
        answerStructure: 70,
        problemSolving: 66,
        evidenceQuote: 'clarify requirements',
        feedbackImprovement: 'Explain the trade-offs behind the storage choice.',
        knowledgeEvidence: [],
      },
    }]);

    const response = await POST(finishRequest());
    const { report } = await response.json();

    expect(response.status).toBe(200);
    expect(report.totalTurns).toBe(1);
    expect(report.questionEvaluations[0].studentAnswer).toContain('clarify requirements');
    expect(report.questionEvaluations[0].modelAnswer).toBe('No verified model answer is available for this question.');
    expect(report.questionEvaluations[0].score).toBe(68);
    expect(mocks.generatePrismJSON).toHaveBeenCalledOnce();
    expect(mocks.updateInterviewSession).toHaveBeenCalledOnce();
  });

  it('does not assign positive scores or call the evaluator when no answers were recorded', async () => {
    mocks.getInterviewTurns.mockReturnValue([]);

    const response = await POST(finishRequest());
    const { report } = await response.json();

    expect(response.status).toBe(200);
    expect(report.overallScore).toBe(0);
    expect(report.strongAreas).toEqual([]);
    expect(report.questionEvaluations).toEqual([]);
    expect(report.estimatedConfidence.score).toBe(0);
    expect(mocks.generatePrismJSON).not.toHaveBeenCalled();
  });
});
