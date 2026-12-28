import { describe, expect, it } from 'vitest';
import {
  classifyIntentFallback,
  normalizeSttText,
  buildNonAnswerReply,
} from '../lib/interview/intent';

describe('Interview Intent Layer', () => {
  it('normalizes shorthand and STT slips and classifies THANKS', () => {
    const cleaned = normalizeSttText('tq for giving me this wonder full opertunity');
    expect(cleaned).toContain('thank you');
    expect(cleaned).toContain('wonderful');
    expect(cleaned).toContain('opportunity');

    const res = classifyIntentFallback(cleaned, 'Tell me about yourself.');
    expect(res.intent).toBe('THANKS');

    const reply = buildNonAnswerReply({
      intent: res.intent,
      currentQuestion: 'Tell me about yourself.',
      questionsLeft: 7,
    });
    expect(reply.acknowledgment.toLowerCase()).toContain('welcome');
    expect(reply.nextQuestion.toLowerCase()).not.toContain('you said');
    expect(reply.acknowledgment.toLowerCase()).not.toContain('i follow that');
  });

  it('classifies GREETING, REPEAT_REQUEST, DONT_KNOW, and NOISE accurately', () => {
    expect(classifyIntentFallback('hi', 'Tell me about yourself.').intent).toBe('GREETING');
    expect(classifyIntentFallback('can you repeat', 'What is a stack?').intent).toBe('REPEAT_REQUEST');
    expect(classifyIntentFallback("I don't know", 'What is a stack?').intent).toBe('DONT_KNOW');
    expect(classifyIntentFallback('', 'What is a stack?').intent).toBe('NOISE');
  });
});
