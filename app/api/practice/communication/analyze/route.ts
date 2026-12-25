import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthenticatedUser } from '@/lib/auth/serverAuth';

export const dynamic = 'force-dynamic';

const AnalyzeSchema = z.object({
  prompt: z.string().min(1).max(1000),
  transcript: z.string().min(1).max(10000),
  durationSeconds: z.number().min(1).max(120).optional(),
  mode: z.enum(['voice', 'text']).default('voice'),
});

const FILLER_WORDS = ['um', 'uh', 'actually', 'basically', 'like', 'you know'] as const;

function countFillers(text: string): Array<{ word: string; count: number }> {
  const lower = text.toLowerCase();
  return FILLER_WORDS.map((word) => {
    const regex = new RegExp(`\\b${word.replace(/\s+/g, '\\s+')}\\b`, 'gi');
    const matches = lower.match(regex);
    return { word, count: matches ? matches.length : 0 };
  }).filter((item) => item.count > 0);
}

export async function POST(req: NextRequest) {
  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const parsed = AnalyzeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid transcript or prompt.' }, { status: 400 });
    }

    const { prompt, transcript, durationSeconds, mode } = parsed.data;
    const words = transcript.trim().split(/\s+/).filter(Boolean);
    const wordCount = words.length;
    const wpm =
      mode === 'voice' && durationSeconds && durationSeconds > 0
        ? Math.round((wordCount / durationSeconds) * 60)
        : null;

    const fillerBreakdown = countFillers(transcript);
    const totalFillers = fillerBreakdown.reduce((acc, f) => acc + f.count, 0);

    const apiKey = process.env.GEMINI_API_KEY;
    let aiResult: {
      communicationScore: number;
      fluency: number;
      grammarAccuracy: number;
      conciseness: number;
      relevance: number;
      strengths: string[];
      weaknesses: string[];
      suggestions: string[];
      improvedAnswer: string;
    } | null = null;

    if (apiKey) {
      try {
        const geminiRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [
                {
                  role: 'user',
                  parts: [
                    {
                      text: `Evaluate this candidate's ${mode} communication response.\nPrompt: ${prompt}\nResponse: ${transcript}\nFiller words detected: ${totalFillers}\nReturn ONLY valid JSON with keys: communicationScore (0-100), fluency (0-100), grammarAccuracy (0-100), conciseness (0-100), relevance (0-100), strengths (string[]), weaknesses (string[]), suggestions (string[]), improvedAnswer (string).`,
                    },
                  ],
                },
              ],
              generationConfig: {
                temperature: 0.2,
                responseMimeType: 'application/json',
              },
            }),
          }
        );

        if (geminiRes.ok) {
          const gJson = await geminiRes.json();
          const text = gJson?.candidates?.[0]?.content?.parts?.[0]?.text;
          if (text) {
            aiResult = JSON.parse(text);
          }
        }
      } catch (err) {
        console.warn('[/api/practice/communication/analyze] Gemini fallback:', err);
      }
    }

    if (!aiResult) {
      const baseScore = Math.max(40, Math.min(92, 65 + Math.min(20, wordCount * 0.4) - totalFillers * 4));
      aiResult = {
        communicationScore: Math.round(baseScore),
        fluency: Math.max(40, Math.round(baseScore - totalFillers * 3)),
        grammarAccuracy: 78,
        conciseness: wordCount > 120 ? 68 : 80,
        relevance: wordCount >= 15 ? 80 : 55,
        strengths: [
          `Delivered ${wordCount} words${wpm ? ` at ${wpm} WPM` : ''}.`,
          ...(totalFillers === 0 ? ['Zero filler words detected.'] : []),
        ],
        weaknesses: [
          ...(totalFillers > 0 ? [`Used ${totalFillers} filler word(s).`] : []),
          ...(wordCount < 20 ? ['Response was brief; add a concrete example and outcome.'] : []),
        ],
        suggestions: [
          'Pause silently for 1–2 seconds instead of using filler words.',
          'Structure your answer with Context → Trade-off → Result.',
        ],
        improvedAnswer:
          'In my Campus Placement Hub project, I chose Redis cache-aside over direct database polling for session state. While it added cache invalidation complexity, it reduced read latency by over 60% during peak traffic.',
      };
    }

    return NextResponse.json({
      mode,
      wordCount,
      wpm,
      totalFillers,
      fillerBreakdown,
      ...aiResult,
    });
  } catch (err) {
    console.error('[/api/practice/communication/analyze] Error:', err);
    return NextResponse.json({ error: 'Failed to analyze communication drill.' }, { status: 500 });
  }
}
