import { describe, it, expect } from 'vitest';
import {
  computeWeightedScore,
  evaluateAnswerFallback,
  decideNextStep,
  type InterviewEngineState,
} from '@/lib/interview/engine';
import { QUESTION_BANK, pickNextQuestion, normalizeQuestionText } from '@/lib/interview/questionBank';

const stackQ = QUESTION_BANK.find((q) => q.id === 'dsa-stack-queue')!;

function baseState(): InterviewEngineState {
  return {
    topic: 'DSA',
    difficulty: 'easy',
    followUpCount: 0,
    consecutiveStrong: 0,
    consecutiveWeak: 0,
    askedIds: [],
    askedNormalizedTexts: [],
  };
}

describe('AI Interview Engine', () => {
  it('catches "stack is FIFO" as a factual error and probes without praise', () => {
    const candidateAnswer = 'i am used in fifo in stack it was very helpful';
    const evalRes = evaluateAnswerFallback(candidateAnswer, stackQ.key_points, stackQ.red_flags);
    expect(evalRes.quality).toBe('wrong');
    expect(evalRes.factual_errors.length).toBeGreaterThan(0);

    const decision = decideNextStep(baseState(), evalRes, stackQ);
    expect(decision.action).toBe('FOLLOW_UP');
    expect(decision.interviewerText).not.toMatch(/You said/i);
    expect(decision.interviewerText).not.toContain(candidateAnswer);
    expect(decision.interviewerText).toMatch(/push 1, 2, 3/i);
  });

  it('handles strong, partial, weak, off_topic, and dont_know deterministically', () => {
    const strongEval = evaluateAnswerFallback(
      'Stack is LIFO used for undo, call stack, and bracket matching, whereas queue is FIFO used in BFS and scheduling.',
      stackQ.key_points,
      stackQ.red_flags
    );
    expect(strongEval.quality).toBe('strong');
    const strongDec = decideNextStep(baseState(), strongEval, stackQ);
    expect(strongDec.action).toBe('FOLLOW_UP');
    expect(strongDec.interviewerText).not.toMatch(/You said/i);

    const partialDec = decideNextStep(
      baseState(),
      { ...strongEval, quality: 'partial', missing_points: ['BFS'] },
      stackQ
    );
    expect(partialDec.action).toBe('FOLLOW_UP');
    expect(partialDec.interviewerText).toContain('BFS');

    const weakDec = decideNextStep(
      baseState(),
      { ...strongEval, quality: 'weak', missing_points: ['LIFO'] },
      stackQ
    );
    expect(weakDec.action).toBe('FOLLOW_UP');

    const offTopicDec = decideNextStep(
      baseState(),
      { ...strongEval, quality: 'off_topic' },
      stackQ
    );
    expect(offTopicDec.action).toBe('FOLLOW_UP');

    const dontKnowDec = decideNextStep(
      baseState(),
      { ...strongEval, quality: 'dont_know' },
      stackQ
    );
    expect(dontKnowDec.action).toBe('NEXT_QUESTION');
    expect(dontKnowDec.interviewerText).toContain("No problem, let's move on.");
  });

  it('blocks duplicate and near-duplicate questions', () => {
    const next = pickNextQuestion({
      topic: 'DSA',
      difficulty: 'easy',
      askedIds: ['dsa-stack-queue'],
      askedNormalizedTexts: [normalizeQuestionText(stackQ.question)],
    });
    expect(next).not.toBeNull();
    expect(next?.id).not.toBe('dsa-stack-queue');
  });

  it('computes weighted score and subtracts 2 points per factual error', () => {
    const score = computeWeightedScore({
      correctness: 8,
      depth: 8,
      clarity: 8,
      examples: 8,
      confidence: 8,
      covered_points: [],
      missing_points: [],
      factual_errors: ['stack is fifo'],
      quality: 'wrong',
      score: 0,
    });
    expect(score).toBe(6);
  });
});
