import { z } from 'zod';
import {
  pickNextQuestion,
  normalizeQuestionText,
  type BankQuestion,
  type Difficulty,
} from './questionBank';

export const EvaluationQualitySchema = z.enum([
  'strong',
  'partial',
  'weak',
  'wrong',
  'off_topic',
  'dont_know',
]);

export const EvaluationSchema = z.object({
  correctness: z.number().min(0).max(10),
  depth: z.number().min(0).max(10),
  clarity: z.number().min(0).max(10),
  examples: z.number().min(0).max(10),
  confidence: z.number().min(0).max(10),
  covered_points: z.array(z.string()),
  missing_points: z.array(z.string()),
  factual_errors: z.array(z.string()),
  quality: EvaluationQualitySchema,
  score: z.number().min(0).max(10),
});

export type AnswerEvaluation = z.infer<typeof EvaluationSchema>;

export interface InterviewEngineState {
  topic: string;
  difficulty: Difficulty;
  followUpCount: number;
  consecutiveStrong: number;
  consecutiveWeak: number;
  askedIds: string[];
  askedNormalizedTexts: string[];
  lastAck?: string;
}

export interface NextStepDecision {
  action: 'FOLLOW_UP' | 'NEXT_QUESTION' | 'END_INTERVIEW';
  interviewerText: string;
  nextQuestion: BankQuestion | null;
  coachTip: string;
  updatedState: InterviewEngineState;
}

const ACKNOWLEDGEMENTS = ['Good.', 'Okay.', 'Fair point.', 'Right.', 'Got it.'];

function pickAck(lastAck?: string): string {
  const pool = ACKNOWLEDGEMENTS.filter((a) => a !== lastAck);
  return pool[0] || 'Okay.';
}

export function computeWeightedScore(evalData: AnswerEvaluation): number {
  const raw =
    evalData.correctness * 0.4 +
    evalData.depth * 0.2 +
    evalData.clarity * 0.15 +
    evalData.examples * 0.15 +
    evalData.confidence * 0.1;
  const penalty = evalData.factual_errors.length * 2;
  return Math.max(0, Math.min(10, Math.round((raw - penalty) * 10) / 10));
}

export function evaluateAnswerFallback(
  answer: string,
  keyPoints: string[],
  redFlags: string[]
): AnswerEvaluation {
  const lower = answer.toLowerCase().trim();
  const words = lower.split(/\s+/).filter(Boolean);

  if (
    lower.includes("don't know") ||
    lower.includes('dont know') ||
    lower.includes('no idea') ||
    lower.includes('not sure')
  ) {
    return {
      correctness: 1,
      depth: 1,
      clarity: 5,
      examples: 0,
      confidence: 3,
      covered_points: [],
      missing_points: keyPoints,
      factual_errors: [],
      quality: 'dont_know',
      score: 1.5,
    };
  }

  const factual_errors = redFlags.filter((rf) => lower.includes(rf.toLowerCase()));
  const covered_points = keyPoints.filter((kp) => lower.includes(kp.toLowerCase()));
  const missing_points = keyPoints.filter((kp) => !covered_points.includes(kp));
  const coverage = keyPoints.length > 0 ? covered_points.length / keyPoints.length : 0.5;

  let quality: AnswerEvaluation['quality'] = 'partial';
  if (factual_errors.length > 0) {
    quality = 'wrong';
  } else if (words.length < 6 || coverage < 0.2) {
    quality = 'weak';
  } else if (coverage >= 0.65) {
    quality = 'strong';
  }

  const correctness = factual_errors.length > 0 ? 2 : Math.round(coverage * 10);
  const depth = Math.min(10, Math.round(coverage * 8 + (words.length > 30 ? 2 : 0)));
  const clarity = words.length >= 8 ? 7 : 4;
  const examples = /example|such as|like|for instance|used in/i.test(lower) ? 7 : 3;
  const confidence = words.length >= 10 ? 7 : 4;

  const evalObj: AnswerEvaluation = {
    correctness,
    depth,
    clarity,
    examples,
    confidence,
    covered_points,
    missing_points,
    factual_errors,
    quality,
    score: 0,
  };
  evalObj.score = computeWeightedScore(evalObj);
  return evalObj;
}

export function decideNextStep(
  state: InterviewEngineState,
  evalData: AnswerEvaluation,
  currentQuestion: BankQuestion
): NextStepDecision {
  const nextState: InterviewEngineState = {
    ...state,
    askedIds: [...state.askedIds],
    askedNormalizedTexts: [...state.askedNormalizedTexts],
  };

  if (!nextState.askedIds.includes(currentQuestion.id)) {
    nextState.askedIds.push(currentQuestion.id);
  }
  const normCurrent = normalizeQuestionText(currentQuestion.question);
  if (!nextState.askedNormalizedTexts.includes(normCurrent)) {
    nextState.askedNormalizedTexts.push(normCurrent);
  }

  // Update difficulty adaptation
  if (evalData.quality === 'strong') {
    nextState.consecutiveStrong += 1;
    nextState.consecutiveWeak = 0;
    if (nextState.consecutiveStrong >= 2) {
      nextState.difficulty = nextState.difficulty === 'easy' ? 'medium' : 'hard';
      nextState.consecutiveStrong = 0;
    }
  } else if (evalData.quality === 'weak' || evalData.quality === 'wrong' || evalData.quality === 'dont_know') {
    nextState.consecutiveWeak += 1;
    nextState.consecutiveStrong = 0;
    if (nextState.consecutiveWeak >= 2) {
      nextState.difficulty = nextState.difficulty === 'hard' ? 'medium' : 'easy';
      nextState.consecutiveWeak = 0;
    }
  }

  const coachTip =
    evalData.missing_points.length > 0
      ? `Cover ${evalData.missing_points.slice(0, 2).join(' and ')} to strengthen your answer.`
      : 'Good coverage. Adding a concrete trade-off or metric makes it even stronger.';

  const canFollowUp = nextState.followUpCount < 2;

  if (evalData.quality === 'wrong' || evalData.factual_errors.length > 0) {
    if (canFollowUp) {
      nextState.followUpCount += 1;
      const probe =
        currentQuestion.id === 'dsa-stack-queue'
          ? 'Let us check that. If you push 1, 2, 3 onto a stack and then pop once, which element comes out?'
          : `Let us double-check ${evalData.factual_errors[0] || 'that detail'}. Could you walk through how it behaves step by step?`;
      return {
        action: 'FOLLOW_UP',
        interviewerText: probe,
        nextQuestion: currentQuestion,
        coachTip,
        updatedState: nextState,
      };
    }
  }

  if (evalData.quality === 'partial' && canFollowUp && evalData.missing_points.length > 0) {
    nextState.followUpCount += 1;
    const ack = pickAck(nextState.lastAck);
    nextState.lastAck = ack;
    return {
      action: 'FOLLOW_UP',
      interviewerText: `${ack} How does ${evalData.missing_points[0]} fit into this?`,
      nextQuestion: currentQuestion,
      coachTip,
      updatedState: nextState,
    };
  }

  if (evalData.quality === 'weak' && canFollowUp) {
    nextState.followUpCount += 1;
    const hint = currentQuestion.key_points[0]
      ? `Think about ${currentQuestion.key_points[0]}.`
      : 'Focus on the core mechanism.';
    return {
      action: 'FOLLOW_UP',
      interviewerText: `${hint} Could you expand on that?`,
      nextQuestion: currentQuestion,
      coachTip,
      updatedState: nextState,
    };
  }

  if (evalData.quality === 'off_topic' && canFollowUp) {
    nextState.followUpCount += 1;
    return {
      action: 'FOLLOW_UP',
      interviewerText: `Let us stay focused on ${currentQuestion.subtopic}. How would you approach this directly?`,
      nextQuestion: currentQuestion,
      coachTip,
      updatedState: nextState,
    };
  }

  if (evalData.quality === 'strong' && canFollowUp && currentQuestion.follow_ups.length > 0) {
    nextState.followUpCount += 1;
    const ack = pickAck(nextState.lastAck);
    nextState.lastAck = ack;
    return {
      action: 'FOLLOW_UP',
      interviewerText: `${ack} ${currentQuestion.follow_ups[0]}`,
      nextQuestion: currentQuestion,
      coachTip,
      updatedState: nextState,
    };
  }

  // Move to next unasked question
  nextState.followUpCount = 0;
  const targetDiff: Difficulty =
    evalData.quality === 'dont_know' ? 'easy' : nextState.difficulty;
  const nextQ = pickNextQuestion({
    topic: nextState.topic,
    difficulty: targetDiff,
    askedIds: nextState.askedIds,
    askedNormalizedTexts: nextState.askedNormalizedTexts,
  });

  if (!nextQ) {
    return {
      action: 'END_INTERVIEW',
      interviewerText: 'Thank you for your time. Do you have any questions for me?',
      nextQuestion: null,
      coachTip,
      updatedState: nextState,
    };
  }

  const prefix =
    evalData.quality === 'dont_know'
      ? "No problem, let's move on."
      : (() => {
          const ack = pickAck(nextState.lastAck);
          nextState.lastAck = ack;
          return ack;
        })();

  return {
    action: 'NEXT_QUESTION',
    interviewerText: `${prefix} ${nextQ.question}`,
    nextQuestion: nextQ,
    coachTip,
    updatedState: nextState,
  };
}
