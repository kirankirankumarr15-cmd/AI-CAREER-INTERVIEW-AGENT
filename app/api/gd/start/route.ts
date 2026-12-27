import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/utils/supabase/server';
import { generatePrismJSON } from '@/lib/ai/claude';
import { GDParticipant, GDTurn } from '@/types';
import { GD_TOPIC_BANK, buildTopicPackForCustomTopic, type GDCategory } from '@/lib/gd/topicPack';
import { GD_TOPICS_CATALOG, type GDTopicRecord } from '@/lib/gd/topicsCatalog';

const StartGDSchema = z.object({
  topicId: z.string().optional(),
  topicTitle: z.string().max(300).optional(),
  topicIndex: z.number().int().min(0).max(100).optional(),
  category: z.string().max(100).optional(),
  customTopic: z.string().max(300).optional(),
  studentName: z.string().min(1).max(100).default('Student'),
  durationMinutes: z.number().int().min(5).max(30).default(10),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = StartGDSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid parameters', details: parsed.error.flatten() }, { status: 400 });
    }

    const { topicId, topicTitle, topicIndex = 0, category, customTopic, studentName, durationMinutes } = parsed.data;

    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    let chosenTopic: GDTopicRecord | null = null;
    if (topicId || topicTitle) {
      const { data: dbTopic } = await supabase
        .from('gd_topics')
        .select('*')
        .or(topicId ? `id.eq.${topicId},title.eq.${topicTitle || ''}` : `title.eq.${topicTitle}`)
        .maybeSingle();
      if (dbTopic) chosenTopic = dbTopic as GDTopicRecord;
    }
    if (!chosenTopic) {
      chosenTopic =
        GD_TOPICS_CATALOG.find(
          (t) => (topicId && t.id === topicId) || (topicTitle && t.title.toLowerCase() === topicTitle.toLowerCase())
        ) || GD_TOPICS_CATALOG[topicIndex % GD_TOPICS_CATALOG.length];
    }

    const topicText = customTopic && customTopic.trim().length > 5 ? customTopic.trim() : chosenTopic.title;
    const topicCategory = chosenTopic.category || category || 'Technology & AI';
    const matchedBank = GD_TOPIC_BANK.find((p) => p.topic === topicText);
    const topicPack = matchedBank || buildTopicPackForCustomTopic(topicText, (category as GDCategory) || 'Technology/AI');
    const inviteHumanFirst = false;

    const sessionId = `gd-${Date.now()}`;

    const moderator: GDParticipant = {
      id: `p-mod-${Date.now()}`,
      role: 'moderator',
      name: 'Dr. Sharma',
      persona: 'PRISM Placement Group Discussion Moderator',
      stance: 'Neutral moderator maintaining constructive turn discipline and structured discourse.',
    };

    const bot1: GDParticipant = {
      id: `p-bot1-${Date.now()}`,
      role: 'bot',
      name: 'Rohan',
      persona: `${topicCategory} Proponent`,
      stance: customTopic ? `Favors supporting perspective on ${topicText}` : chosenTopic.stance_a_label,
    };

    const bot2: GDParticipant = {
      id: `p-bot2-${Date.now()}`,
      role: 'bot',
      name: 'Sneha',
      persona: `${topicCategory} Critical Analyst`,
      stance: customTopic ? `Favors cautionary perspective on ${topicText}` : chosenTopic.stance_b_label,
    };

    const human: GDParticipant = {
      id: `p-human-${Date.now()}`,
      role: 'human',
      name: studentName,
      persona: 'Candidate',
    };

    const participants = [moderator, bot1, bot2, human];

    const openingPrompt = `
You are Dr. Sharma, an esteemed Placement Moderator conducting a collegiate Group Discussion for engineering campus recruitment.
Topic: "${topicText}"
Category: "${topicCategory}"

TASK:
Generate a professional 60-second OPENING SPEECH:
1. State the topic and category clearly.
2. Outline the 3 rules (listen actively, cite facts/examples, use Raise Hand).
3. Invite ${bot1.name} to initiate the discussion.
Keep it under 80 words.

Return ONLY valid JSON:
{
  "content": "Good morning candidates...",
  "suggestedStarter": "${bot1.name} may initiate."
}
`;

    let openingText = `Good morning candidates. Welcome to today's ${topicCategory} group discussion on "${topicText}". We are evaluating content, clarity, initiative, and respectful listening. ${inviteHumanFirst ? `${studentName}, would you like to open?` : `${bot1.name}, would you like to initiate the discussion?`}`;

    try {
      const gen = await Promise.race([
        generatePrismJSON<{ content: string; suggestedStarter?: string }>({
          systemPrompt: 'You are the PRISM Group Discussion Moderator.',
          userPrompt: openingPrompt,
        }),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 3500)),
      ]);
      if (gen?.content) {
        openingText = gen.content;
      }
    } catch (err) {
      console.warn('[GD Start API] AI Opening fallback used:', err);
    }

    const openingTurn: GDTurn = {
      id: `turn-0-${Date.now()}`,
      sessionId,
      participantId: moderator.id,
      speakerName: moderator.name,
      speakerRole: 'moderator',
      turnIndex: 0,
      content: openingText,
      inputMethod: 'system',
      timestampMs: Date.now(),
      durationSeconds: 20,
    };

    // Store in Supabase if user is authenticated
    if (user) {
      const { data: sessionData } = await supabase
        .from('gd_sessions')
        .insert({
          user_id: user.id,
          topic: topicText,
          status: 'in_progress',
          duration_seconds: durationMinutes * 60,
          turns: [openingTurn],
        })
        .select()
        .maybeSingle();

      if (sessionData) {
        // Insert participants
        await supabase.from('gd_participants').insert(
          participants.map((p) => ({
            session_id: sessionData.id,
            role: p.role,
            name: p.name,
            persona: p.persona,
            stance: p.stance,
          }))
        );

        // Insert opening turn
        await supabase.from('gd_turns').insert({
          session_id: sessionData.id,
          participant_id: moderator.id,
          speaker_name: moderator.name,
          speaker_role: 'moderator',
          turn_index: 0,
          content: openingText,
          inputMethod: 'system',
          duration_seconds: 20,
          timestamp_ms: Date.now(),
        });

        return NextResponse.json({
          sessionId: sessionData.id,
          topic: topicText,
          durationMinutes,
          participants,
          openingTurn,
          topicPack,
        });
      }
    }

    return NextResponse.json({
      sessionId,
      topic: topicText,
      durationMinutes,
      participants,
      openingTurn,
      topicPack,
    });
  } catch (err) {
    console.error('[GD Start API] Fatal error:', err);
    return NextResponse.json({ error: 'Failed to initialize Group Discussion' }, { status: 500 });
  }
}

