import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  HUMAN_INVITED_WINDOW_MS,
  POST_BOT_HUMAN_WINDOW_MS,
  computeThinkingDelayMs,
  canStartBotTurn,
  didModeratorAddressHuman,
  decideNextGDTurn,
  validateGDReply,
  buildStanceSentence,
  buildPersonaFallback,
  type FloorState,
} from '@/lib/gd/stateMachine';
import type { GDParticipant, GDTurn } from '@/types';

const participants: GDParticipant[] = [
  { id: 'mod-1', name: 'Dr. Sharma', role: 'moderator', persona: 'Moderator' },
  { id: 'bot-rohan', name: 'Rohan', role: 'bot', persona: 'Analytical', stance: 'Favors remote & async focus' },
  { id: 'bot-sneha', name: 'Sneha', role: 'bot', persona: 'Collaborative', stance: 'Favors in-person mentorship & onboarding' },
  { id: 'human-1', name: 'kiran', role: 'human', persona: 'Candidate' },
];

function makeIdleFloor(overrides: Partial<FloorState> = {}): FloorState {
  return {
    holder: 'none',
    status: 'idle',
    floor_started_at: 0,
    human_deadline: null,
    bot_chain_count: 0,
    pending_turn_id: null,
    ...overrides,
  };
}

describe('GD Floor Controller & Human-First Turn-Taking', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('gives floor to human for 30s when moderator addresses them by name and blocks bots', () => {
    const turns: GDTurn[] = [
      {
        id: 't-mod',
        sessionId: 's1',
        participantId: 'mod-1',
        speakerName: 'Dr. Sharma',
        speakerRole: 'moderator',
        turnIndex: 3,
        content: 'kiran, we would love to hear your perspective. Would you like to add a point?',
        inputMethod: 'system',
        timestampMs: Date.now(),
        durationSeconds: 4,
      },
    ];

    expect(didModeratorAddressHuman(turns[0], 'kiran')).toBe(true);

    const dec = decideNextGDTurn(turns, participants);
    expect(dec.shouldWaitForHuman).toBe(true);
    expect(dec.humanWindowMs).toBe(HUMAN_INVITED_WINDOW_MS);
    expect(dec.speaker?.role).toBe('human');

    // Until 30s passes, floor holder is human so no bot starts
    let botResumedAfterTimeout = false;
    const floorWithHuman = makeIdleFloor({ holder: 'human', status: 'listening' });
    expect(
      canStartBotTurn({
        floor: floorWithHuman,
        isTtsSpeaking: false,
        isHumanActive: false,
        lastSpeakerName: 'Dr. Sharma',
        candidateBotName: 'Rohan',
      })
    ).toBe(false);

    const timer = setTimeout(() => {
      const expiredDec = decideNextGDTurn(turns, participants, { humanWindowExpired: true });
      if (expiredDec.intent === 'MODERATOR_TIMEOUT_RESUME' && !expiredDec.shouldWaitForHuman) {
        botResumedAfterTimeout = true;
      }
    }, HUMAN_INVITED_WINDOW_MS);

    vi.advanceTimersByTime(29_999);
    expect(botResumedAfterTimeout).toBe(false);
    vi.advanceTimersByTime(1);
    expect(botResumedAfterTimeout).toBe(true);
    clearTimeout(timer);

    const afterExpiry = decideNextGDTurn(turns, participants, { humanWindowExpired: true });
    expect(afterExpiry.intent).toBe('MODERATOR_TIMEOUT_RESUME');
    expect(afterExpiry.shouldWaitForHuman).toBe(false);
  });

  it('opens a 12s human listening window after any bot turn and blocks back-to-back bot chain when bot_chain_count >= 1', () => {
    const botTurn: GDTurn = {
      id: 't-rohan',
      sessionId: 's1',
      participantId: 'bot-rohan',
      speakerName: 'Rohan',
      speakerRole: 'bot',
      turnIndex: 1,
      content: 'Structured documentation and async code reviews help new engineers retain context reliably.',
      inputMethod: 'voice',
      timestampMs: Date.now(),
      durationSeconds: 7,
    };

    const waitingDec = decideNextGDTurn([botTurn], participants);
    expect(waitingDec.shouldWaitForHuman).toBe(true);
    expect(waitingDec.humanWindowMs).toBe(POST_BOT_HUMAN_WINDOW_MS);
    expect(waitingDec.speaker).toBeNull();

    // After 12s expires without human input, Sneha gets the turn
    const afterWindow = decideNextGDTurn([botTurn], participants, { humanWindowExpired: true });
    expect(afterWindow.shouldWaitForHuman).toBe(false);
    expect(afterWindow.speaker?.name).toBe('Sneha');
    expect(afterWindow.intent).toBe('REBUT_BOT');

    // Guard check: bot_chain_count >= 1 prevents an immediate second bot reply
    expect(
      canStartBotTurn({
        floor: makeIdleFloor({ bot_chain_count: 1 }),
        isTtsSpeaking: false,
        isHumanActive: false,
        lastSpeakerName: 'Rohan',
        candidateBotName: 'Sneha',
      })
    ).toBe(false);

    // Same speaker cannot speak twice in a row
    expect(
      canStartBotTurn({
        floor: makeIdleFloor({ bot_chain_count: 0 }),
        isTtsSpeaking: false,
        isHumanActive: false,
        lastSpeakerName: 'Rohan',
        candidateBotName: 'Rohan',
      })
    ).toBe(false);
  });

  it('refuses to start a bot turn while TTS audio is still playing or human is active', () => {
    expect(
      canStartBotTurn({
        floor: makeIdleFloor(),
        isTtsSpeaking: true,
        isHumanActive: false,
        lastSpeakerName: 'kiran',
        candidateBotName: 'Rohan',
      })
    ).toBe(false);

    expect(
      canStartBotTurn({
        floor: makeIdleFloor(),
        isTtsSpeaking: false,
        isHumanActive: true,
        lastSpeakerName: 'kiran',
        candidateBotName: 'Rohan',
      })
    ).toBe(false);

    expect(
      canStartBotTurn({
        floor: makeIdleFloor(),
        isTtsSpeaking: false,
        isHumanActive: false,
        lastSpeakerName: 'kiran',
        candidateBotName: 'Rohan',
      })
    ).toBe(true);
  });

  it('computes randomized thinking delay of 4-7s for short messages and 7-10s for long messages', () => {
    expect(computeThinkingDelayMs('Short point about code quality.', () => 0)).toBe(4000);
    expect(computeThinkingDelayMs('Short point about code quality.', () => 1)).toBe(7000);

    const longMsg = Array.from({ length: 45 }, (_, i) => `word${i}`).join(' ');
    expect(computeThinkingDelayMs(longMsg, () => 0)).toBe(7000);
    expect(computeThinkingDelayMs(longMsg, () => 1)).toBe(10000);
  });

  it('rejects raw stance labels and verbatim topic titles inside validateGDReply', () => {
    const rawStanceReply =
      'Building on your point, from Favors in-person mentorship & onboarding, we must track sprint unblocking speed carefully.';
    const res1 = validateGDReply(rawStanceReply, '', [], {
      stanceLabels: ['Favors remote & async focus', 'Favors in-person mentorship & onboarding'],
      topicTitle: 'Remote Work vs. Office Collaboration: The Optimal Model for Entry-Level Engineers',
    });
    expect(res1.valid).toBe(false);
    expect(res1.reasons.some((r) => r.includes('raw stance label'))).toBe(true);

    const verbatimTopicReply =
      'Let us look closely at Remote Work vs. Office Collaboration: The Optimal Model for Entry-Level Engineers and measure weekly defect rates.';
    const res2 = validateGDReply(verbatimTopicReply, '', [], {
      stanceLabels: ['Favors remote & async focus'],
      topicTitle: 'Remote Work vs. Office Collaboration: The Optimal Model for Entry-Level Engineers',
    });
    expect(res2.valid).toBe(false);
    expect(res2.reasons.some((r) => r.includes('verbatim topic title'))).toBe(true);
  });

  it('converts raw stance labels into natural spoken phrases and never repeats identical fallbacks', () => {
    expect(buildStanceSentence('Favors remote & async focus')).toBe(
      'a focus on remote & async focus drives stronger long-term outcomes'
    );

    const seen: string[] = [];
    for (let i = 0; i < 4; i++) {
      const next = buildPersonaFallback({
        bot: participants[2],
        topic: 'Remote Work vs. Office Collaboration',
        intent: i === 0 ? 'INITIATE' : 'REBUT_BOT',
        referenceName: i % 2 === 0 ? 'kiran' : 'Rohan',
        earlierMessages: seen,
      });
      expect(seen).not.toContain(next);
      expect(next).not.toMatch(/Favors in-person/i);
      seen.push(next);
    }
  });
});
