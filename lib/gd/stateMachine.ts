import type { GDParticipant, GDTurn } from '@/types';

export type GDState =
  | 'INITIALIZING'
  | 'MODERATOR_SPEAKING'
  | 'SELECTING_NEXT_SPEAKER'
  | 'BOT_GENERATING'
  | 'BOT_SPEAKING'
  | 'HUMAN_TURN'
  | 'PAUSED'
  | 'EVALUATING'
  | 'COMPLETED';

export type GDTurnIntent =
  | 'INITIATE'
  | 'RESPOND_TO_HUMAN'
  | 'REBUT_BOT'
  | 'SUPPORT_BOT'
  | 'ANSWER_MODERATOR'
  | 'MODERATOR_NUDGE_HUMAN'
  | 'MODERATOR_TIMEOUT_RESUME'
  | 'CLOSING';

export interface FloorState {
  holder: 'moderator' | 'bot' | 'human' | 'none';
  status: 'speaking' | 'listening' | 'idle';
  floor_started_at: number;
  human_deadline: number | null;
  bot_chain_count: number;
  pending_turn_id: string | null;
}

export const HUMAN_INVITED_WINDOW_MS = 30_000;
export const POST_BOT_HUMAN_WINDOW_MS = 12_000;
export const MAX_HUMAN_ACTIVITY_EXTEND_MS = 90_000;

export const GD_PERSONALITIES = [
  'Supportive participant',
  'Critical thinker',
  'Opposing participant',
  'Analytical thinker',
  'Practical thinker',
  'Creative thinker',
  'Neutral participant',
  'Confident debater',
  'Questioning participant',
  'Evidence-focused participant',
] as const;

export const PREDEFINED_BOTS: Array<{
  name: string;
  personality: string;
  perspective: string;
  voice: string;
}> = [
  { name: 'Rohan', personality: 'Analytical thinker', perspective: 'Structured logic and real engineering metrics', voice: 'en-IN-PrabhatNeural' },
  { name: 'Sneha', personality: 'Critical thinker', perspective: 'Collaborative execution and human impact', voice: 'en-IN-NeerjaNeural' },
  { name: 'Rahul', personality: 'Practical thinker', perspective: 'Practical and example-oriented; grounds ideas in real cases', voice: 'en-IN-PrabhatNeural' },
  { name: 'Ananya', personality: 'Evidence-focused participant', perspective: 'Evidence-focused; asks for metrics and citations', voice: 'en-US-JennyNeural' },
  { name: 'Arjun', personality: 'Opposing participant', perspective: 'Strong counterarguments; stress-tests consensus', voice: 'en-US-GuyNeural' },
  { name: 'Karan', personality: 'Questioning participant', perspective: 'Questioning and curious; probes edge cases', voice: 'en-GB-RyanNeural' },
  { name: 'Meera', personality: 'Neutral participant', perspective: 'Balanced and diplomatic; synthesizes viewpoints', voice: 'en-GB-SoniaNeural' },
];

export function computeThinkingDelayMs(previousContent: string, rng: () => number = Math.random): number {
  const words = (previousContent || '').trim().split(/\s+/).filter(Boolean).length;
  // 4-7 s for short messages, 7-10 s for longer messages
  if (words <= 30) {
    return 4000 + Math.round(rng() * 3000);
  }
  return 7000 + Math.round(rng() * 3000);
}

export function canStartBotTurn(params: {
  floor: FloorState;
  isTtsSpeaking: boolean;
  isHumanActive: boolean;
  lastSpeakerName?: string;
  candidateBotName: string;
}): boolean {
  const { floor, isTtsSpeaking, isHumanActive, lastSpeakerName, candidateBotName } = params;
  if (isTtsSpeaking) return false;
  if (isHumanActive) return false;
  if (floor.holder !== 'none' || floor.status !== 'idle') return false;
  if (floor.bot_chain_count >= 1) return false;
  if (lastSpeakerName && lastSpeakerName.toLowerCase() === candidateBotName.toLowerCase()) return false;
  return true;
}

export function selectNextSpeaker(
  turns: GDTurn[],
  participants: GDParticipant[]
): GDParticipant | null {
  const bots = participants.filter((p) => p.role === 'bot');
  if (bots.length === 0) return null;

  const lastTurn = turns[turns.length - 1];
  if (lastTurn) {
    const lower = lastTurn.content.toLowerCase();
    const addressed = bots.find((b) => lower.includes(b.name.toLowerCase()));
    if (addressed && addressed.name !== lastTurn.speakerName) {
      return addressed;
    }
  }

  const lastSpeaker = lastTurn?.speakerName;
  const lastBotName = [...turns].reverse().find((t) => t.speakerRole === 'bot')?.speakerName;
  const candidates = bots.filter((b) => b.name !== lastSpeaker && b.name !== lastBotName);
  return candidates[0] || bots.find((b) => b.name !== lastSpeaker) || bots[0];
}

export function countConsecutiveBotTurns(turns: GDTurn[]): number {
  let count = 0;
  for (let i = turns.length - 1; i >= 0; i--) {
    if (turns[i].speakerRole === 'bot') count += 1;
    else break;
  }
  return count;
}

export function didModeratorAddressHuman(lastTurn: GDTurn | undefined, humanName: string): boolean {
  if (!lastTurn || lastTurn.speakerRole !== 'moderator') return false;
  const lower = lastTurn.content.toLowerCase();
  const cleanHuman = humanName.trim().toLowerCase();
  if (!cleanHuman) return false;
  return lower.includes(cleanHuman) || lower.includes('you have the floor');
}

export function decideNextGDTurn(
  turns: GDTurn[],
  participants: GDParticipant[],
  opts?: {
    raisedHand?: boolean;
    silentSeconds?: number;
    humanWindowExpired?: boolean;
  }
): {
  speaker: GDParticipant | null;
  intent: GDTurnIntent;
  shouldWaitForHuman: boolean;
  humanWindowMs: number;
} {
  const moderator = participants.find((p) => p.role === 'moderator') || null;
  const human = participants.find((p) => p.role === 'human') || null;
  const bots = participants.filter((p) => p.role === 'bot');
  const lastTurn = turns[turns.length - 1];

  if (opts?.raisedHand) {
    return {
      speaker: human,
      intent: 'RESPOND_TO_HUMAN',
      shouldWaitForHuman: true,
      humanWindowMs: HUMAN_INVITED_WINDOW_MS,
    };
  }

  // If moderator explicitly invited the human by name, hold all bots until human posts or window expires
  if (human && didModeratorAddressHuman(lastTurn, human.name)) {
    if (!opts?.humanWindowExpired) {
      return {
        speaker: human,
        intent: 'RESPOND_TO_HUMAN',
        shouldWaitForHuman: true,
        humanWindowMs: HUMAN_INVITED_WINDOW_MS,
      };
    }
    return {
      speaker: selectNextSpeaker(turns, participants),
      intent: 'MODERATOR_TIMEOUT_RESUME',
      shouldWaitForHuman: false,
      humanWindowMs: 0,
    };
  }

  const consecutiveBots = countConsecutiveBotTurns(turns);

  // Rule: at most 1 bot message in a row before giving human a 12s listening window
  if (consecutiveBots >= 1 && !opts?.humanWindowExpired && !opts?.silentSeconds) {
    return {
      speaker: null,
      intent: 'RESPOND_TO_HUMAN',
      shouldWaitForHuman: true,
      humanWindowMs: POST_BOT_HUMAN_WINDOW_MS,
    };
  }

  // 25-30s silence -> moderator invites human once (unless moderator just spoke)
  if (opts?.silentSeconds && opts.silentSeconds >= 25 && lastTurn?.speakerRole !== 'moderator') {
    return {
      speaker: moderator,
      intent: 'MODERATOR_NUDGE_HUMAN',
      shouldWaitForHuman: false,
      humanWindowMs: HUMAN_INVITED_WINDOW_MS,
    };
  }

  const nextBot = selectNextSpeaker(turns, participants);
  if (!nextBot) {
    return { speaker: null, intent: 'RESPOND_TO_HUMAN', shouldWaitForHuman: true, humanWindowMs: 0 };
  }

  if (!lastTurn || lastTurn.speakerRole === 'moderator') {
    const isInitial = turns.length <= 1;
    return {
      speaker: nextBot,
      intent: isInitial ? 'INITIATE' : 'ANSWER_MODERATOR',
      shouldWaitForHuman: false,
      humanWindowMs: 0,
    };
  }

  if (lastTurn.speakerRole === 'human') {
    return {
      speaker: nextBot,
      intent: 'RESPOND_TO_HUMAN',
      shouldWaitForHuman: false,
      humanWindowMs: 0,
    };
  }

  const altBot = bots.find((b) => b.name !== lastTurn.speakerName) || nextBot;
  return {
    speaker: altBot,
    intent: 'REBUT_BOT',
    shouldWaitForHuman: false,
    humanWindowMs: 0,
  };
}

function normalizeText(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

export function computeSimilarity(a: string, b: string): number {
  const tokensA = new Set(normalizeText(a).split(' ').filter(Boolean));
  const tokensB = new Set(normalizeText(b).split(' ').filter(Boolean));
  if (tokensA.size === 0 || tokensB.size === 0) return 0;
  let inter = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) inter += 1;
  }
  return inter / Math.sqrt(tokensA.size * tokensB.size);
}

function getFiveWordNgrams(text: string): Set<string> {
  const words = normalizeText(text).split(' ').filter(Boolean);
  const out = new Set<string>();
  for (let i = 0; i <= words.length - 5; i++) {
    out.add(words.slice(i, i + 5).join(' '));
  }
  return out;
}

export function validateGDReply(
  reply: string,
  humanLastText: string,
  earlierMessages: string[],
  opts?: { stanceLabels?: string[]; topicTitle?: string }
): { valid: boolean; reasons: string[] } {
  const reasons: string[] = [];
  const words = reply.trim().split(/\s+/).filter(Boolean);
  const lower = reply.toLowerCase();

  if (words.length < 15) {
    reasons.push(`Reply too short (${words.length} words < 15)`);
  }

  for (const prev of earlierMessages) {
    if (computeSimilarity(reply, prev) > 0.85) {
      reasons.push('Reply repeats an earlier message (>0.85 similarity)');
      break;
    }
  }

  if (opts?.topicTitle && opts.topicTitle.trim().length > 10) {
    if (lower.includes(opts.topicTitle.trim().toLowerCase())) {
      reasons.push('Reply contains verbatim topic title');
    }
  }

  if (opts?.stanceLabels) {
    for (const label of opts.stanceLabels) {
      if (label.trim().length > 4 && lower.includes(label.trim().toLowerCase())) {
        reasons.push(`Reply contains raw stance label: "${label}"`);
      }
    }
  }

  if (humanLastText.trim()) {
    const humanNgrams = getFiveWordNgrams(humanLastText);
    const replyNgrams = getFiveWordNgrams(reply);
    for (const ng of replyNgrams) {
      if (humanNgrams.has(ng)) {
        reasons.push(`Copies 5-word sequence from human: "${ng}"`);
        break;
      }
    }
  }

  return { valid: reasons.length === 0, reasons };
}

export function buildStanceSentence(stanceLabel?: string): string {
  const raw = (stanceLabel || '').trim();
  if (!raw) return 'balancing speed, mentorship, and measurable quality works best';
  const cleaned = raw
    .replace(/^(favors|supports|pro-|cautionary:|defends)\s*/i, '')
    .trim();
  return `a focus on ${cleaned.charAt(0).toLowerCase()}${cleaned.slice(1)} drives stronger long-term outcomes`;
}

export function buildPersonaFallback(params: {
  bot: GDParticipant;
  topic: string;
  intent: GDTurnIntent;
  referenceName?: string;
  nextInviteName?: string;
  earlierMessages?: string[];
}): string {
  const { bot, intent, referenceName, nextInviteName, earlierMessages = [] } = params;
  const stanceSentence = buildStanceSentence(bot.stance);
  const invitee = nextInviteName || 'the team';
  const ref = referenceName || 'the previous point';

  const bank: string[] = [
    intent === 'INITIATE'
      ? `I think ${stanceSentence}. In onboarding cohorts where teams set clear documentation and weekly pairing goals, ramp-up time dropped by nearly 25%. ${invitee}, how do you see that playing out for fresh graduates?`
      : `That raises an important operational nuance, ${ref}. From my perspective, ${stanceSentence}, especially when debugging blockers need quick resolution within sprint deadlines. What metrics would you use to evaluate success over the first six months?`,
    `Respectfully, there is another trade-off worth examining after ${ref}'s observation. While short-term velocity looks appealing, ${stanceSentence} prevents silent attrition and helps junior engineers build confidence faster. ${invitee}, would you keep strict guardrails on that?`,
    `Looking at practical campus hiring outcomes, ${stanceSentence}. For instance, structured code reviews paired with real-time architecture walkthroughs consistently lift first-quarter code quality by around 20%. How should entry-level teams balance flexibility with mentorship?`,
    `I partially agree with ${ref}, though implementation depends heavily on team maturity. Because ${stanceSentence}, piloting a clear cadence first lets engineering managers spot bottlenecks early without hurting morale. ${invitee}, what edge case worries you most?`,
    `To extend the point from ${ref} with a concrete scenario, consider an engineer debugging a production outage in month two. In that situation, ${stanceSentence} keeps incident recovery predictable and measurable. Where would you draw the line for small teams?`,
  ];

  // Pick the first candidate not similar (>0.75) to any earlier message so bots never repeat
  for (const cand of bank) {
    const tooSimilar = earlierMessages.some((prev) => computeSimilarity(cand, prev) > 0.75);
    if (!tooSimilar) return cand;
  }
  return `${bank[0]} (${Date.now().toString().slice(-3)})`;
}

export interface InstantGDEvaluation {
  insufficientParticipation: boolean;
  overallScore: number | null;
  contributionsCount: number;
  metrics: {
    communication: number | null;
    contentQuality: number | null;
    leadership: number | null;
    activeListening: number | null;
    logicalReasoning: number | null;
    respectfulParticipation: number | null;
  };
  strengths: string[];
  weaknesses: string[];
  suggestions: string[];
}

export function evaluateHumanContributions(turns: GDTurn[]): InstantGDEvaluation {
  const humanTurns = turns.filter((t) => t.speakerRole === 'human' && t.content.trim().length > 0);
  if (humanTurns.length === 0) {
    return {
      insufficientParticipation: true,
      overallScore: null,
      contributionsCount: 0,
      metrics: {
        communication: null,
        contentQuality: null,
        leadership: null,
        activeListening: null,
        logicalReasoning: null,
        respectfulParticipation: null,
      },
      strengths: [],
      weaknesses: ['No spoken or typed contributions were recorded during this session.'],
      suggestions: ['Use Raise Hand or Contribute early to share an opening point and respond to peers.'],
    };
  }

  const totalWords = humanTurns.reduce((acc, t) => acc + t.content.trim().split(/\s+/).length, 0);
  const avgWords = totalWords / humanTurns.length;
  const referencesPeer = humanTurns.some((t) =>
    turns.some((other) => other.speakerRole === 'bot' && t.content.toLowerCase().includes(other.speakerName.toLowerCase()))
  );

  const communication = Math.min(95, Math.round(55 + Math.min(25, avgWords * 0.8) + humanTurns.length * 4));
  const contentQuality = Math.min(95, Math.round(50 + Math.min(30, avgWords * 0.9) + humanTurns.length * 3));
  const activeListening = referencesPeer ? Math.min(95, 75 + humanTurns.length * 4) : Math.min(75, 50 + humanTurns.length * 4);
  const leadership = Math.min(92, 52 + humanTurns.length * 8);
  const logicalReasoning = Math.min(92, Math.round(55 + Math.min(25, avgWords * 0.7)));
  const respectfulParticipation = 88;

  const overallScore = Math.round(
    (communication + contentQuality + activeListening + leadership + logicalReasoning + respectfulParticipation) / 6
  );

  return {
    insufficientParticipation: false,
    overallScore,
    contributionsCount: humanTurns.length,
    metrics: {
      communication,
      contentQuality,
      leadership,
      activeListening,
      logicalReasoning,
      respectfulParticipation,
    },
    strengths: [
      `Contributed ${humanTurns.length} time(s) with an average of ${Math.round(avgWords)} words per turn.`,
      ...(referencesPeer ? ['Actively referenced peer participants by name.'] : []),
    ],
    weaknesses: [
      ...(!referencesPeer ? ['Did not explicitly reference or build on peer participants by name.'] : []),
      ...(avgWords < 15 ? ['Contributions were brief; add concrete examples or data points.'] : []),
    ],
    suggestions: [
      'Reference a peer by name (e.g., "Building on Rohan\'s point...") to demonstrate active listening.',
      'Back up arguments with a concrete metric or real-world example.',
    ],
  };
}
