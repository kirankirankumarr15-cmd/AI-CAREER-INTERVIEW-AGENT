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
  | 'CLOSING';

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

export function decideNextGDTurn(
  turns: GDTurn[],
  participants: GDParticipant[],
  opts?: { raisedHand?: boolean; silentSeconds?: number }
): { speaker: GDParticipant | null; intent: GDTurnIntent; shouldWaitForHuman: boolean } {
  const moderator = participants.find((p) => p.role === 'moderator') || null;
  const human = participants.find((p) => p.role === 'human') || null;
  const bots = participants.filter((p) => p.role === 'bot');
  const lastTurn = turns[turns.length - 1];

  if (opts?.raisedHand) {
    return { speaker: human, intent: 'RESPOND_TO_HUMAN', shouldWaitForHuman: true };
  }

  const consecutiveBots = countConsecutiveBotTurns(turns);

  // If human has been silent for >= 25s while waiting, moderator nudges them by name
  if (opts?.silentSeconds && opts.silentSeconds >= 25 && lastTurn?.speakerRole !== 'moderator') {
    return { speaker: moderator, intent: 'MODERATOR_NUDGE_HUMAN', shouldWaitForHuman: false };
  }

  // Never exceed 2 consecutive bot turns; pause for human after 2 bot turns
  if (consecutiveBots >= 2) {
    return { speaker: null, intent: 'RESPOND_TO_HUMAN', shouldWaitForHuman: true };
  }

  const nextBot = selectNextSpeaker(turns, participants);
  if (!nextBot) {
    return { speaker: null, intent: 'RESPOND_TO_HUMAN', shouldWaitForHuman: true };
  }

  if (!lastTurn || lastTurn.speakerRole === 'moderator') {
    const isInitial = turns.length <= 1;
    return {
      speaker: nextBot,
      intent: isInitial ? 'INITIATE' : 'ANSWER_MODERATOR',
      shouldWaitForHuman: false,
    };
  }

  if (lastTurn.speakerRole === 'human') {
    return { speaker: nextBot, intent: 'RESPOND_TO_HUMAN', shouldWaitForHuman: false };
  }

  // Last speaker was a bot, and we have < 2 consecutive bots -> other bot rebuts/supports
  const altBot = bots.find((b) => b.name !== lastTurn.speakerName) || nextBot;
  return {
    speaker: altBot,
    intent: Math.random() > 0.4 ? 'REBUT_BOT' : 'SUPPORT_BOT',
    shouldWaitForHuman: false,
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
  earlierMessages: string[]
): { valid: boolean; reasons: string[] } {
  const reasons: string[] = [];
  const words = reply.trim().split(/\s+/).filter(Boolean);

  if (words.length < 15) {
    reasons.push(`Reply too short (${words.length} words < 15)`);
  }

  for (const prev of earlierMessages) {
    if (computeSimilarity(reply, prev) > 0.85) {
      reasons.push('Reply repeats an earlier message (>0.85 similarity)');
      break;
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

export function buildPersonaFallback(params: {
  bot: GDParticipant;
  topic: string;
  intent: GDTurnIntent;
  referenceName?: string;
}): string {
  const { bot, topic, intent, referenceName } = params;
  const stanceHint = bot.stance || 'taking a balanced engineering approach';
  const refPrefix = referenceName
    ? `Building on ${referenceName}'s point, `
    : 'Looking at the core trade-offs here, ';

  if (intent === 'INITIATE') {
    return `To initiate our discussion on ${topic}, I strongly lean toward ${stanceHint}. In recent engineering teams, structured workflows paired with clear ownership have improved delivery velocity by nearly 25%. How do others here weigh short-term onboarding speed against long-term scalability?`;
  }
  if (intent === 'REBUT_BOT') {
    return `${refPrefix}we should carefully test that assumption in real fresher cohorts. From ${stanceHint}, relying on one rigid model overlooks measurable productivity drops during complex debugging sprints. Shouldn't teams tailor this based on milestone complexity?`;
  }
  if (intent === 'RESPOND_TO_HUMAN') {
    return `${refPrefix}that adds an important practical angle to our discussion. From ${stanceHint}, combining clear mentorship metrics with iterative feedback loops helps entry-level engineers ramp up almost 30% faster. What metric would you prioritize first to track that progress?`;
  }
  return `${refPrefix}integrating evidence-based checkpoints into ${topic} ensures fair and scalable outcomes. If we look at ${stanceHint}, having measurable KPIs keeps the team aligned without sacrificing speed. Would everyone agree that piloting this with clear guardrails makes the most sense?`;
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
