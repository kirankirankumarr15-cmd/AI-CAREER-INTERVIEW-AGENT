import { NextResponse } from 'next/server';

export async function POST(req: Request) {
  try {
    const key = process.env.GEMINI_API_KEY;
    if (!key) {
      return NextResponse.json(
        { error: 'GEMINI_API_KEY is not configured on the server.' },
        { status: 500 }
      );
    }

    const formData = await req.formData();
    const audioFile = formData.get('audio');
    if (!audioFile || !(audioFile instanceof Blob)) {
      return NextResponse.json({ error: 'Missing audio file.' }, { status: 400 });
    }

    if (audioFile.size < 400) {
      return NextResponse.json({ transcript: '' });
    }

    const arrayBuffer = await audioFile.arrayBuffer();
    const base64Audio = Buffer.from(arrayBuffer).toString('base64');
    const mimeType = audioFile.type && audioFile.type.startsWith('audio/')
      ? audioFile.type.split(';')[0]
      : 'audio/webm';

    const models = [
      process.env.GEMINI_MODEL && process.env.GEMINI_MODEL !== 'gemini-3.8-flash' ? process.env.GEMINI_MODEL : 'gemini-3.5-flash',
      'gemini-3.5-flash',
      'gemini-2.5-flash',
      'gemini-flash-latest',
    ].filter((v, i, a): v is string => !!v && a.indexOf(v) === i);

    const payload = {
      contents: [
        {
          role: 'user',
          parts: [
            {
              inlineData: {
                mimeType,
                data: base64Audio,
              },
            },
            {
              text: 'Transcribe the spoken words in this audio verbatim in English. Return ONLY the plain transcript text without quotes, labels, or commentary. If there is no clear speech, return an empty string.',
            },
          ],
        },
      ],
      generationConfig: {
        temperature: 0.1,
        maxOutputTokens: 1024,
      },
    };

    let lastStatus = 502;
    let lastMsg = 'Transcription failed';

    for (const model of models) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 20000);

      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': key,
          },
          body: JSON.stringify(payload),
          signal: ctrl.signal,
        });
        clearTimeout(timer);

        if (res.ok) {
          const data = await res.json();
          const transcript = (
            data?.candidates?.[0]?.content?.parts
              ?.map((p: { text?: string }) => p.text ?? '')
              .join(' ') ?? ''
          )
            .replace(/^["']|["']$/g, '')
            .trim();
          return NextResponse.json({ transcript, model });
        }

        const errData = await res.json().catch(() => null);
        lastStatus = res.status;
        lastMsg = errData?.error?.message || res.statusText;
      } catch (err) {
        clearTimeout(timer);
        lastMsg = err instanceof Error ? err.message : 'Network timeout';
      }
    }

    return NextResponse.json(
      { error: `Audio transcription failed: ${lastMsg}` },
      { status: lastStatus >= 400 ? lastStatus : 502 }
    );
  } catch (err) {
    console.error('[/api/speech/transcribe] Error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
