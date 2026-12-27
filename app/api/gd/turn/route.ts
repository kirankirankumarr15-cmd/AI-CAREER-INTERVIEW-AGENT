import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/utils/supabase/server';
import { generatePrismJSON } from '@/lib/ai/claude';
import type { GDParticipant, GDTurn } from '@/types';
import { detectCopiedOrInvalidContribution, type CoachEvaluation } from '@/lib/gd/topicPack';
import {
  decideNextGDTurn,
  validateGDReply,
  buildPersonaFallback,
} from '@/lib/gd/stateMachine';

const TurnRequestSchema = z.object({
  sessionId: z.string(),
  topic: z.string(),
  studentContent: z.string().optional(),
  inputMethod: z.enum(['voice', 'text', 'system']).default('voice'),
  raisedHand: z.boolean().optional().default(false),
  silentSeconds: z.number().optional().default(0),
  topicPack: z.any().optional(),
  recentTurns: z.array(
    z.object({
      speakerName: z.string(),
      speakerRole: z.enum(['moderator', 'human', 'bot']),
      content: z.string(),
      turnIndex: z.number(),
    })
  ),
  participants: z.array(
    z.object({
      id: z.string(),
      role: z.enum(['moderator', 'human', 'bot']),
      name: z.string(),
      persona: z.string().optional(),
      stance: z.string().optional(),
    })
  ),
});

const BotReplySchema = z.object({
  speaker: z.string().optional(),
  text: z.string().min(10),
  references: z.string().optional(),
  stance_shift: z.boolean().optional(),
});

// Rate limit: max 1 auto-bot request per second per session
const sessionRateMap = new Map<string, number>();

async function generateWithTimeout<T>(fn: () => Promise<T | null>, ms = 8000): Promise<T | null> {
  return Promise.race([
    fn(),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), ms)),
  ]);
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = TurnRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid payload', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { sessionId, topic, studentContent, raisedHand, silentSeconds, recentTurns, participants } =
      parsed.data;

    // Rate limit auto-bot calls (bypass if human explicitly interacted via submit/raiseHand)
    if (!studentContent && !raisedHand) {
      const now = Date.now();
      const lastReq = sessionRateMap.get(sessionId) || 0;
      if (now - lastReq < 900) {
        return NextResponse.json({ error: 'Rate limited' }, { status: 429 });
      }
      sessionRateMap.set(sessionId, now);
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const moderator: GDParticipant = participants.find((p) => p.role === 'moderator') || {
      id: 'p-mod',
      role: 'moderator',
      name: 'Dr. Sharma',
    };
    const human: GDParticipant = participants.find((p) => p.role === 'human') || {
      id: 'p-human',
      role: 'human',
      name: 'Candidate',
    };
    const bots: GDParticipant[] = participants.filter((p) => p.role === 'bot');
    const currentTurnIndex = recentTurns.length;

    // Case 1: Human raised hand -> moderator grants the floor immediately
    if (raisedHand) {
      const modSpeech = `${human.name}, go ahead — you have the floor. Please share your perspective.`;
      const modTurn: GDTurn = {
        id: `turn-${currentTurnIndex}-${Date.now()}`,
        sessionId,
        participantId: moderator.id,
        speakerName: moderator.name,
        speakerRole: 'moderator',
        turnIndex: currentTurnIndex,
        content: modSpeech,
        inputMethod: 'system',
        timestampMs: Date.now(),
        durationSeconds: 4,
      };
      return NextResponse.json({ nextTurn: modTurn, speaker: moderator, waitForHuman: true });
    }

    // Cast recentTurns to GDTurn[] shape for Turn Manager
    const turnHistory = recentTurns.map((t, idx) => ({
      id: `hist-${idx}`,
      sessionId,
      participantId: '',
      speakerName: t.speakerName,
      speakerRole: t.speakerRole,
      turnIndex: t.turnIndex,
      content: t.content,
      inputMethod: 'text' as const,
      timestampMs: Date.now(),
      durationSeconds: 10,
    }));

    // Check if human submitted copied or empty content
    const lastTurn = turnHistory[turnHistory.length - 1];
    if (studentContent && lastTurn?.speakerRole === 'human') {
      const lastMod = [...turnHistory].slice(0, -1).reverse().find((t) => t.speakerRole === 'moderator');
      const { isEmpty, isCopied } = detectCopiedOrInvalidContribution(
        lastTurn.content,
        lastMod?.content || ''
      );
      if (isEmpty || isCopied) {
        const redirectTurn: GDTurn = {
          id: `turn-${currentTurnIndex}-${Date.now()}`,
          sessionId,
          participantId: moderator.id,
          speakerRole: 'moderator',
          speakerName: moderator.name,
          content: `${human.name}, could you share your own perspective in your own words on "${topic}"?`,
          inputMethod: 'system',
          turnIndex: currentTurnIndex,
          timestampMs: Date.now(),
          durationSeconds: 6,
        };
        const coachEvaluation: CoachEvaluation = {
          scores: {
            contentRelevance: 2,
            structureClarity: 2,
            listening: 3,
            initiative: 5,
            articulation: 6,
            courtesy: 8,
          },
          whatWorked: 'You stepped up to take the floor.',
          improveNext: 'Share your own original perspective instead of repeating the prompt.',
          betterSample: `I believe ${topic.slice(0, 45)} requires balancing practical execution with measurable outcomes.`,
          flags: {
            offTopic: isEmpty,
            copiedText: isCopied,
            repeatedPoint: false,
            interrupted: false,
            monologue: false,
            oneSided: false,
          },
        };
        return NextResponse.json({ nextTurn: redirectTurn, speaker: moderator, coachEvaluation, waitForHuman: true });
      }
    }

    // Decide next speaker via deterministic Turn Manager
    const decision = decideNextGDTurn(turnHistory, participants, { silentSeconds });

    if (decision.intent === 'MODERATOR_NUDGE_HUMAN') {
      const nudgeTurn: GDTurn = {
        id: `turn-${currentTurnIndex}-${Date.now()}`,
        sessionId,
        participantId: moderator.id,
        speakerName: moderator.name,
        speakerRole: 'moderator',
        turnIndex: currentTurnIndex,
        content: `${human.name}, we would love to hear your perspective. Would you like to add a point?`,
        inputMethod: 'system',
        timestampMs: Date.now(),
        durationSeconds: 5,
      };
      return NextResponse.json({ nextTurn: nudgeTurn, speaker: moderator, waitForHuman: true });
    }

    if (decision.shouldWaitForHuman || !decision.speaker || decision.speaker.role !== 'bot') {
      return NextResponse.json({ waitForHuman: true, nextTurn: null });
    }

    const respondingBot = decision.speaker || bots[0];
    const lastNonMod = [...turnHistory].reverse().find((t) => t.speakerRole !== 'moderator');
    const referenceName =
      decision.intent === 'RESPOND_TO_HUMAN'
        ? human.name
        : lastNonMod?.speakerName;

    const transcriptExcerpt = recentTurns
      .slice(-8)
      .map((t) => `${t.speakerName} (${t.speakerRole}): "${t.content}"`)
      .join('\n');

    const systemPrompt = `You are ${respondingBot.name}, a fresher engineering candidate in a placement group discussion. You favour ${respondingBot.stance || 'a balanced practical approach'}. Speak naturally in 2-4 sentences, no markdown. Always do at least one of: refer to a specific earlier point by the speaker's name, give one concrete example, number or metric, or ask a short challenging question. Be respectful, never interrupt, never insult. Do not repeat points already made. Do not repeat your own earlier sentences. Do not reveal you are an AI or mention scoring.`;

    const botPrompt = `Topic: "${topic}"
Intent: ${decision.intent}
${referenceName ? `Address / reference: ${referenceName}` : ''}

Recent messages:
${transcriptExcerpt || '(Opening turn)'}
${studentContent ? `\nLatest point from ${human.name}: "${studentContent}"` : ''}

Return ONLY valid JSON:
{
  "speaker": "${respondingBot.name}",
  "text": "Your 2-4 sentence spoken response",
  "references": "${referenceName || ''}",
  "stance_shift": false
}`;

    const humanLastText =
      studentContent ||
      [...turnHistory].reverse().find((t) => t.speakerRole === 'human')?.content ||
      '';
    const earlierMessages = recentTurns.map((t) => t.content);

    let generatedContent: string | null = null;

    // Try up to 2 attempts (initial + 1 retry) with Guard validation
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const raw = await generateWithTimeout(
          () =>
            generatePrismJSON<{
              speaker?: string;
              text?: string;
              content?: string;
              references?: string;
              stance_shift?: boolean;
            }>({
              systemPrompt,
              userPrompt: botPrompt,
            }),
          8000
        );

        const candidateText = (raw?.text || raw?.content || '').trim();
        const validated = BotReplySchema.safeParse({
          speaker: raw?.speaker,
          text: candidateText,
          references: raw?.references,
          stance_shift: raw?.stance_shift,
        });

        if (validated.success) {
          const guard = validateGDReply(validated.data.text, humanLastText, earlierMessages);
          if (guard.valid) {
            generatedContent = validated.data.text;
            break;
          }
        }
      } catch (err) {
        console.warn(`[GD Turn API] Attempt ${attempt + 1} failed:`, err);
      }
    }

    if (!generatedContent) {
      generatedContent = buildPersonaFallback({
        bot: respondingBot,
        topic,
        intent: decision.intent,
        referenceName,
      });
    }

    const nextTurn: GDTurn = {
      id: `turn-${currentTurnIndex}-${Date.now()}`,
      sessionId,
      participantId: respondingBot.id,
      speakerName: respondingBot.name,
      speakerRole: 'bot',
      turnIndex: currentTurnIndex,
      content: generatedContent,
      inputMethod: 'voice',
      timestampMs: Date.now(),
      durationSeconds: Math.max(8, Math.round(generatedContent.split(/\s+/).length / 2.2)),
    };

    if (user) {
      try {
        await supabase.from('gd_turns').insert({
          session_id: sessionId,
          participant_id: respondingBot.id,
          speaker_name: respondingBot.name,
          speaker_role: 'bot',
          turn_index: currentTurnIndex,
          content: generatedContent,
          input_method: 'voice',
          duration_seconds: nextTurn.durationSeconds,
          timestamp_ms: Date.now(),
        });
      } catch {
        // Non-blocking persistence
      }
    }

    return NextResponse.json({
      nextTurn,
      speaker: respondingBot,
      intent: decision.intent,
    });
  } catch (err) {
    console.error('[GD Turn API] Fatal error:', err);
    return NextResponse.json({ error: 'Failed to process discussion turn' }, { status: 500 });
  }
}
