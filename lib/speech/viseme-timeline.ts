export type RhubarbViseme = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H' | 'X';

export interface VisemeCue {
  timeMs: number;
  durationMs: number;
  viseme: RhubarbViseme;
}

/**
 * Maps a character/digraph to Rhubarb Lip Sync's standard viseme set (A-H, X).
 */
function charToViseme(ch: string, nextCh: string): RhubarbViseme {
  const c = ch.toLowerCase();
  const pair = c + nextCh.toLowerCase();

  if (pair === 'th' || pair === 'sh' || pair === 'ch') return 'H';
  if (pair === 'oo' || pair === 'ou') return 'F';
  if (pair === 'ee' || pair === 'ea') return 'C';

  if ('pbm'.includes(c)) return 'A';
  if ('fv'.includes(c)) return 'G';
  if ('wq'.includes(c)) return 'F';
  if ('u'.includes(c)) return 'F';
  if ('o'.includes(c)) return 'E';
  if ('a'.includes(c)) return 'D';
  if ('eiy'.includes(c)) return 'C';
  if ('l'.includes(c)) return 'H';
  if ('kgtdnsrzcjx'.includes(c)) return 'B';

  return 'X';
}

/**
 * Generates a deterministic, speech-timed viseme timeline from spoken text.
 */
export function buildVisemeTimeline(text: string): VisemeCue[] {
  if (!text || !text.trim()) return [];

  const cues: VisemeCue[] = [];
  let cursorMs = 0;
  const clean = text.trim();

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const nextCh = clean[i + 1] ?? '';

    if (ch === ' ') {
      cursorMs += 35;
      continue;
    }
    if (',;:'.includes(ch)) {
      cues.push({ timeMs: cursorMs, durationMs: 140, viseme: 'X' });
      cursorMs += 140;
      continue;
    }
    if ('.!?'.includes(ch)) {
      cues.push({ timeMs: cursorMs, durationMs: 240, viseme: 'X' });
      cursorMs += 240;
      continue;
    }

    const viseme = charToViseme(ch, nextCh);
    const durationMs = viseme === 'X' ? 45 : 62;
    const prev = cues[cues.length - 1];
    if (prev && prev.viseme === viseme) {
      prev.durationMs += durationMs;
    } else {
      cues.push({ timeMs: cursorMs, durationMs, viseme });
    }
    cursorMs += durationMs;
  }

  cues.push({ timeMs: cursorMs, durationMs: 120, viseme: 'X' });
  return cues;
}

export function getVisemeAtTime(cues: VisemeCue[], elapsedMs: number): RhubarbViseme {
  if (!cues.length) return 'X';
  for (let i = 0; i < cues.length; i++) {
    const cue = cues[i];
    if (elapsedMs >= cue.timeMs && elapsedMs < cue.timeMs + cue.durationMs) {
      return cue.viseme;
    }
  }
  return 'X';
}
