import { describe, it, expect } from 'vitest';
import {
  selectNextSpeaker,
  decideNextGDTurn,
  validateGDReply,
  buildPersonaFallback,
  evaluateHumanContributions,
} from '@/lib/gd/stateMachine';
import type { GDParticipant, GDTurn } from '@/types';

const participants: GDParticipant[] = [
  { id: 'mod-1', name: 'Dr. Sharma', role: 'moderator', persona: 'Moderator' },
  { id: 'bot-rohan', name: 'Rohan', role: 'bot', persona: 'Analytical', stance: 'Favors remote work' },
  { id: 'bot-sneha', name: 'Sneha', role: 'bot', persona: 'Collaborative', stance: 'Favors in-person collaboration' },
  { id: 'human-1', name: 'Kiran', role: 'human', persona: 'Candidate' },
];

describe('GD Turn Manager, Output Guard & Evaluation', () => {
  it('selects Rohan when Dr. Sharma invites Rohan to initiate', () => {
    const turns: GDTurn[] = [
      {
        id: 't1',
        sessionId: 's1',
        participantId: 'mod-1',
        speakerName: 'Dr. Sharma',
        speakerRole: 'moderator',
        turnIndex: 0,
        content: 'Rohan, would you like to initiate the discussion?',
        inputMethod: 'system',
        timestampMs: Date.now(),
        durationSeconds: 5,
      },
    ];
    const next = selectNextSpeaker(turns, participants);
    expect(next?.name).toBe('Rohan');
    const dec = decideNextGDTurn(turns, participants);
    expect(dec.speaker?.name).toBe('Rohan');
    expect(dec.intent).toBe('INITIATE');
    expect(dec.shouldWaitForHuman).toBe(false);
  });

  it('caps consecutive bot turns at 2 and yields floor on Raise Hand or 25s silence', () => {
    const twoBotTurns: GDTurn[] = [
      {
        id: 'b1',
        sessionId: 's1',
        participantId: 'bot-rohan',
        speakerName: 'Rohan',
        speakerRole: 'bot',
        turnIndex: 1,
        content: 'Remote work improves deep-work focus by 25 percent.',
        inputMethod: 'voice',
        timestampMs: Date.now(),
        durationSeconds: 10,
      },
      {
        id: 'b2',
        sessionId: 's1',
        participantId: 'bot-sneha',
        speakerName: 'Sneha',
        speakerRole: 'bot',
        turnIndex: 2,
        content: 'However, in-person onboarding helps freshers unblock faster.',
        inputMethod: 'voice',
        timestampMs: Date.now(),
        durationSeconds: 10,
      },
    ];

    const pauseDec = decideNextGDTurn(twoBotTurns, participants);
    expect(pauseDec.shouldWaitForHuman).toBe(true);

    const raiseDec = decideNextGDTurn(twoBotTurns.slice(0, 1), participants, { raisedHand: true });
    expect(raiseDec.speaker?.name).toBe('Kiran');
    expect(raiseDec.shouldWaitForHuman).toBe(true);

    const nudgeDec = decideNextGDTurn(twoBotTurns, participants, { silentSeconds: 25 });
    expect(nudgeDec.speaker?.name).toBe('Dr. Sharma');
    expect(nudgeDec.intent).toBe('MODERATOR_NUDGE_HUMAN');
  });

  it('rejects short (<15 words), duplicate, or 5-word copied replies in Output Guard', () => {
    const shortRes = validateGDReply('I agree.', '', []);
    expect(shortRes.valid).toBe(false);

    const dupRes = validateGDReply(
      'Remote work boosts engineering focus and cuts daily commute overhead across cities.',
      '',
      ['Remote work boosts engineering focus and cuts daily commute overhead across cities.']
    );
    expect(dupRes.valid).toBe(false);

    const copyRes = validateGDReply(
      'I think remote work is definitely better for new grads in all cases.',
      'remote work is definitely better for new grads today',
      []
    );
    expect(copyRes.valid).toBe(false);
  });

  it('produces valid persona fallback when Gemini fails and scores human turns only', () => {
    const fallback = buildPersonaFallback({
      bot: participants[1],
      topic: 'Remote Work vs. Office Collaboration',
      intent: 'INITIATE',
    });
    expect(fallback.split(/\s+/).length).toBeGreaterThanOrEqual(15);

    expect(evaluateHumanContributions([]).insufficientParticipation).toBe(true);
  });
});
