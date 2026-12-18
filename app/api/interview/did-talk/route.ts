import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const maxDuration = 15;

const DEFAULT_PRESENTER_URL =
  'https://create-images-results.d-id.com/DefaultPresenters/Noelle_f/image.jpeg';

export async function POST(req: Request) {
  try {
    const apiKey = process.env.DID_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ fallback: true, reason: 'DID_API_KEY not configured' });
    }

    const body = await req.json().catch(() => ({}));
    const text = typeof body?.text === 'string' ? body.text.trim() : '';
    if (!text) {
      return NextResponse.json({ error: 'Missing text' }, { status: 400 });
    }

    const authHeader = `Basic ${Buffer.from(apiKey).toString('base64')}`;

    // 1. Create talk
    const createRes = await fetch('https://api.d-id.com/talks', {
      method: 'POST',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        source_url: DEFAULT_PRESENTER_URL,
        script: {
          type: 'text',
          input: text.slice(0, 500),
          provider: {
            type: 'microsoft',
            voice_id: 'en-US-JennyNeural',
          },
        },
        config: {
          fluent: true,
          pad_audio: 0.0,
        },
      }),
    });

    if (!createRes.ok) {
      const errText = await createRes.text().catch(() => '');
      console.warn('[D-ID] Create talk failed:', createRes.status, errText.slice(0, 200));
      return NextResponse.json({ fallback: true, status: createRes.status });
    }

    const created = (await createRes.json()) as { id?: string };
    const talkId = created.id;
    if (!talkId) {
      return NextResponse.json({ fallback: true });
    }

    // 2. Poll briefly (up to ~7.5s) for the video URL
    for (let i = 0; i < 10; i++) {
      await new Promise((r) => setTimeout(r, 750));
      const pollRes = await fetch(`https://api.d-id.com/talks/${encodeURIComponent(talkId)}`, {
        headers: {
          Authorization: authHeader,
          Accept: 'application/json',
        },
      });
      if (!pollRes.ok) continue;
      const pollData = (await pollRes.json()) as { status?: string; result_url?: string };
      if (pollData.status === 'done' && pollData.result_url) {
        return NextResponse.json({ videoUrl: pollData.result_url, talkId });
      }
      if (pollData.status === 'error' || pollData.status === 'rejected') {
        return NextResponse.json({ fallback: true });
      }
    }

    return NextResponse.json({ fallback: true, reason: 'timeout' });
  } catch (err) {
    console.warn('[D-ID] Error:', err);
    return NextResponse.json({ fallback: true });
  }
}
