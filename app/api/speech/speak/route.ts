import { NextResponse } from 'next/server';
import { z } from 'zod';

const SpeakSchema = z.object({
  text: z.string().min(1).max(2500),
  voiceId: z.string().optional(),
});

// Default ElevenLabs voice: "Sarah" (clear, natural, professional interviewer tone)
const DEFAULT_VOICE_ID = process.env.ELEVENLABS_VOICE_ID || 'EXAVITQu4vr4xnSDxMaL';

export async function POST(req: Request) {
  try {
    const apiKey = process.env.ELEVENLABS_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ error: 'ELEVENLABS_API_KEY not configured' }, { status: 503 });
    }

    const body = await req.json().catch(() => ({}));
    const parsed = SpeakSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid text payload' }, { status: 400 });
    }

    const voiceId = parsed.data.voiceId || DEFAULT_VOICE_ID;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);

    try {
      const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`, {
        method: 'POST',
        headers: {
          'xi-api-key': apiKey,
          'Content-Type': 'application/json',
          Accept: 'audio/mpeg',
        },
        body: JSON.stringify({
          text: parsed.data.text,
          model_id: 'eleven_flash_v2_5',
          voice_settings: {
            stability: 0.5,
            similarity_boost: 0.75,
          },
        }),
        signal: ctrl.signal,
      });
      clearTimeout(timer);

      if (!res.ok) {
        const errTxt = await res.text().catch(() => '');
        return NextResponse.json(
          { error: `ElevenLabs error (${res.status}): ${errTxt.slice(0, 200)}` },
          { status: 502 }
        );
      }

      const audioBuffer = await res.arrayBuffer();
      return new Response(audioBuffer, {
        status: 200,
        headers: {
          'Content-Type': 'audio/mpeg',
          'Cache-Control': 'no-store',
        },
      });
    } catch (err) {
      clearTimeout(timer);
      return NextResponse.json(
        { error: err instanceof Error ? err.message : 'ElevenLabs request timed out' },
        { status: 504 }
      );
    }
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
