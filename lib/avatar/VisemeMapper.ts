import {
  buildVisemeTimeline,
  getVisemeAtTime,
  type RhubarbViseme,
  type VisemeCue,
} from '@/lib/speech/viseme-timeline';
import type { VisemeTarget } from './types';

/**
 * Target mouth kinematics for each Rhubarb viseme calibrated to Mira's resting portrait.
 * Note: Mira's resting portrait has a slightly open smile, so closed shapes (X, A)
 * use negative jawOpen to cleanly bring the lower lip up to close the mouth.
 */
const VISEME_KINEMATICS: Record<RhubarbViseme, Omit<VisemeTarget, 'energy'>> = {
  // Silence / rest: lips gently closed
  X: { jawOpen: -0.34, lipWidth: 0.0, lipRound: 0.0, upperTeeth: 0.05, lowerLipTuck: 0.0 },
  // Bilabial M / B / P: lips pressed closed
  A: { jawOpen: -0.44, lipWidth: -0.04, lipRound: 0.0, upperTeeth: 0.0, lowerLipTuck: 0.0 },
  // Consonants (K, G, T, D, N, S, Z): slightly parted narrow aperture
  B: { jawOpen: 0.16, lipWidth: 0.06, lipRound: 0.05, upperTeeth: 0.45, lowerLipTuck: 0.0 },
  // Front vowels (E, I, Y, EE): wider mouth corners, moderate vertical opening
  C: { jawOpen: 0.46, lipWidth: 0.18, lipRound: 0.05, upperTeeth: 0.65, lowerLipTuck: 0.0 },
  // Open vowels (A, AH, AA): fullest vertical jaw opening
  D: { jawOpen: 0.92, lipWidth: 0.06, lipRound: 0.15, upperTeeth: 0.72, lowerLipTuck: 0.0 },
  // Mid rounded vowels (O, OH): rounded oval aperture
  E: { jawOpen: 0.62, lipWidth: -0.18, lipRound: 0.78, upperTeeth: 0.35, lowerLipTuck: 0.0 },
  // Narrow rounded vowels (U, OO, W): tight puckered lips
  F: { jawOpen: 0.28, lipWidth: -0.26, lipRound: 0.95, upperTeeth: 0.15, lowerLipTuck: 0.0 },
  // Labiodental (F, V): lower lip tucks slightly under upper teeth
  G: { jawOpen: -0.08, lipWidth: 0.04, lipRound: 0.0, upperTeeth: 0.55, lowerLipTuck: 0.75 },
  // Alveolar / palatal (L, TH, SH, CH): moderate open with subtle teeth
  H: { jawOpen: 0.36, lipWidth: 0.04, lipRound: 0.25, upperTeeth: 0.58, lowerLipTuck: 0.0 },
};

export function getVisemeKinematics(viseme: RhubarbViseme, energy = 1): VisemeTarget {
  const base = VISEME_KINEMATICS[viseme] ?? VISEME_KINEMATICS.X;
  const clampedEnergy = Math.max(0, Math.min(1, energy));
  // If audio energy is near zero during speaking, decay positive openings toward neutral closed
  const modulatedJaw =
    base.jawOpen > 0 ? base.jawOpen * (0.25 + 0.75 * clampedEnergy) : base.jawOpen;
  return {
    ...base,
    jawOpen: Math.max(-0.5, Math.min(1, modulatedJaw)),
    energy: clampedEnergy,
  };
}

export function lerpVisemeTarget(
  current: VisemeTarget,
  next: VisemeTarget,
  alpha: number
): VisemeTarget {
  const a = Math.max(0, Math.min(1, alpha));
  const lerp = (x: number, y: number) => x + (y - x) * a;
  return {
    jawOpen: lerp(current.jawOpen, next.jawOpen),
    lipWidth: lerp(current.lipWidth, next.lipWidth),
    lipRound: lerp(current.lipRound, next.lipRound),
    upperTeeth: lerp(current.upperTeeth, next.upperTeeth),
    lowerLipTuck: lerp(current.lowerLipTuck, next.lowerLipTuck),
    energy: lerp(current.energy, next.energy),
  };
}

/**
 * Scales a viseme timeline proportionally to match actual playable audio duration
 * so mouth shapes stay aligned with the audio playback clock.
 */
export function buildScaledVisemeTimeline(
  text: string,
  targetDurationMs?: number
): { cues: VisemeCue[]; totalDurationMs: number } {
  const rawCues = buildVisemeTimeline(text);
  if (rawCues.length === 0) return { cues: [], totalDurationMs: 0 };

  const last = rawCues[rawCues.length - 1];
  const rawDuration = last.timeMs + last.durationMs;
  if (!targetDurationMs || !Number.isFinite(targetDurationMs) || targetDurationMs <= 0 || rawDuration <= 0) {
    return { cues: rawCues, totalDurationMs: rawDuration };
  }

  const ratio = targetDurationMs / rawDuration;
  const scaled = rawCues.map((cue) => ({
    viseme: cue.viseme,
    timeMs: cue.timeMs * ratio,
    durationMs: cue.durationMs * ratio,
  }));
  return { cues: scaled, totalDurationMs: targetDurationMs };
}

export function sampleTimelineViseme(cues: VisemeCue[], elapsedMs: number): RhubarbViseme {
  return getVisemeAtTime(cues, elapsedMs);
}

/**
 * Estimates the phoneme viseme right at a given character offset (used with SpeechSynthesis onboundary).
 */
export function getVisemeAtCharIndex(text: string, charIndex: number, wordElapsedMs = 0): RhubarbViseme {
  if (!text) return 'X';
  const safeIdx = Math.max(0, Math.min(text.length - 1, charIndex));
  // Advance character offset slightly inside the current spoken word based on time since boundary
  const subOffset = Math.min(8, Math.floor(wordElapsedMs / 65));
  const slice = text.slice(safeIdx, Math.min(text.length, safeIdx + 12));
  const localCues = buildVisemeTimeline(slice);
  if (localCues.length === 0) return 'X';
  return getVisemeAtTime(localCues, subOffset * 65);
}

/**
 * Normalizes Markdown, code symbols, and shorthand before sending text to TTS
 * so Mira speaks naturally and never reads asterisks, backticks, or raw JSON aloud.
 */
export function normalizeTextForSpeech(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(/```[\s\S]*?```/g, ' the code snippet shown on screen ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*[-*•]\s+/gm, '')
    .replace(/\bUI\/UX\b/gi, 'U I and U X')
    .replace(/\bCI\/CD\b/gi, 'C I C D')
    .replace(/\bREST API\b/gi, 'rest A P I')
    .replace(/\bSQL\b/g, 'sequel')
    .replace(/\bNoSQL\b/gi, 'No Sequel')
    .replace(/\s+/g, ' ')
    .trim();
}
