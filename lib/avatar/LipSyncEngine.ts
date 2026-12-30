import type { RhubarbViseme, VisemeCue } from '@/lib/speech/viseme-timeline';
import type { AudioSynchronizer } from './AudioSynchronizer';
import {
  buildScaledVisemeTimeline,
  getVisemeAtCharIndex,
  getVisemeKinematics,
  lerpVisemeTarget,
  sampleTimelineViseme,
} from './VisemeMapper';
import type {
  AvatarExpression,
  AvatarFramePose,
  LipSyncMode,
  VisemeTarget,
} from './types';

export interface LipSyncStepInput {
  nowPerfMs: number;
  isSpeaking: boolean;
  isListening: boolean;
  isThinking: boolean;
  isPaused: boolean;
  expression: AvatarExpression;
  reducedMotion?: boolean;
}

/**
 * Pure per-frame animation & lip-sync engine driven by requestAnimationFrame
 * and synchronized to the active AudioSynchronizer clock.
 */
export class LipSyncEngine {
  private cues: VisemeCue[] = [];
  private spokenText = '';
  private currentTarget: VisemeTarget = getVisemeKinematics('X', 0);
  private lastDurationMs: number | null = null;
  private lastFramePerfMs = 0;
  private measuredFps = 60;

  // Natural irregular blink state
  private nextBlinkAtMs = 2600;
  private blinkStartMs: number | null = null;
  private readonly blinkDurationMs = 150;

  public setSpeechText(text: string): void {
    this.spokenText = text || '';
    this.lastDurationMs = null;
    const built = buildScaledVisemeTimeline(this.spokenText);
    this.cues = built.cues;
  }

  public resetMouth(): void {
    this.currentTarget = getVisemeKinematics('X', 0);
  }

  public step(
    input: LipSyncStepInput,
    audioSync?: AudioSynchronizer | null
  ): AvatarFramePose {
    const now = input.nowPerfMs;
    const dtMs = this.lastFramePerfMs > 0 ? Math.min(80, Math.max(1, now - this.lastFramePerfMs)) : 16.67;
    this.lastFramePerfMs = now;
    const instantFps = 1000 / dtMs;
    this.measuredFps = Math.round(this.measuredFps * 0.85 + instantFps * 0.15);

    // 1. Irregular natural blink computation
    if (this.blinkStartMs === null && now >= this.nextBlinkAtMs) {
      this.blinkStartMs = now;
    }
    let blink = 0;
    if (this.blinkStartMs !== null) {
      const blinkElapsed = now - this.blinkStartMs;
      if (blinkElapsed >= this.blinkDurationMs) {
        this.blinkStartMs = null;
        // Irregular interval between 2.8s and 5.6s
        this.nextBlinkAtMs = now + 2800 + ((now * 7919) % 2800);
        blink = 0;
      } else {
        // Smooth bell curve: closes rapidly then opens slightly softer
        const p = blinkElapsed / this.blinkDurationMs;
        blink = Math.sin(p * Math.PI);
      }
    }

    // 2. Subtle head pose & breathing (respecting reduced motion)
    const sec = now / 1000;
    let headX = 0;
    let headY = 0;
    let headTiltDeg = 0;
    let breathScale = 1;

    if (!input.reducedMotion && !input.isPaused) {
      breathScale = 1 + Math.sin(sec * 1.45) * 0.0025;
      if (input.isSpeaking) {
        headX = Math.sin(sec * 1.1) * 2.2;
        headY = Math.sin(sec * 2.1) * 1.6;
        headTiltDeg = Math.sin(sec * 0.85) * 0.55;
      } else if (input.isListening) {
        headX = Math.sin(sec * 0.55) * 1.2;
        headY = Math.sin(sec * 1.25) * 1.8;
        // Gentle attentive head tilt while candidate speaks
        headTiltDeg = -0.85 + Math.sin(sec * 0.6) * 0.35;
      } else if (input.isThinking) {
        headX = Math.sin(sec * 0.7) * 1.6;
        headY = -1.2 + Math.sin(sec * 1.1) * 0.8;
        headTiltDeg = 0.7;
      } else {
        headX = Math.sin(sec * 0.4) * 0.8;
        headY = Math.sin(sec * 0.9) * 0.7;
        headTiltDeg = Math.sin(sec * 0.35) * 0.25;
      }
    }

    // 3. Viseme + Audio Clock Synchronization
    let activeViseme: RhubarbViseme = 'X';
    let syncMode: LipSyncMode = 'idle';
    let lastDriftMs = 0;
    let desiredTarget = getVisemeKinematics('X', 0);

    if (input.isSpeaking && !input.isPaused) {
      const sample = audioSync?.sample(now);

      if (sample && sample.isPlaying && !sample.isPaused) {
        syncMode = sample.syncMode;

        // Re-scale timeline once real MP3 duration arrives
        if (
          sample.durationMs &&
          sample.durationMs > 0 &&
          this.lastDurationMs !== sample.durationMs &&
          this.spokenText
        ) {
          this.lastDurationMs = sample.durationMs;
          this.cues = buildScaledVisemeTimeline(this.spokenText, sample.durationMs).cues;
        }

        if (sample.syncMode === 'speech-boundary' && sample.boundaryCharIndex !== null) {
          const wordElapsed = sample.boundaryUpdatedAtMs !== null ? Math.max(0, now - sample.boundaryUpdatedAtMs) : 0;
          activeViseme = getVisemeAtCharIndex(this.spokenText, sample.boundaryCharIndex, wordElapsed);
          desiredTarget = getVisemeKinematics(activeViseme, sample.vocalEnergy);
        } else {
          activeViseme = sampleTimelineViseme(this.cues, sample.playbackMs);
          if (sample.syncMode === 'audio-clock+analyser') {
            // If vocal band energy is silent, keep lips cleanly closed regardless of text cursor
            if (sample.vocalEnergy <= 0.01 && sample.fricativeEnergy <= 0.01) {
              activeViseme = 'X';
              desiredTarget = getVisemeKinematics('X', 0);
            } else if (sample.fricativeEnergy > sample.vocalEnergy * 1.15) {
              activeViseme = 'G';
              desiredTarget = getVisemeKinematics('G', sample.fricativeEnergy);
            } else {
              desiredTarget = getVisemeKinematics(activeViseme, sample.vocalEnergy);
            }
          } else {
            desiredTarget = getVisemeKinematics(activeViseme, sample.vocalEnergy);
          }
        }
        lastDriftMs = Math.round(dtMs);
      } else {
        // Fallback before first boundary fires or if playback is stalled
        desiredTarget = getVisemeKinematics('X', 0);
      }
    } else if (input.expression === 'warm_smile' || input.expression === 'encouraging') {
      desiredTarget = {
        jawOpen: -0.14,
        lipWidth: 0.08,
        lipRound: 0,
        upperTeeth: 0.22,
        lowerLipTuck: 0,
        energy: 0,
      };
    }

    // Smooth exponential blending prevents lip jitter while preserving fast bilabial closes
    const smoothSpeed = desiredTarget.jawOpen > this.currentTarget.jawOpen ? 16 : 12;
    const alpha = 1 - Math.exp(-(smoothSpeed * dtMs) / 1000);
    this.currentTarget = lerpVisemeTarget(this.currentTarget, desiredTarget, alpha);

    return {
      viseme: activeViseme,
      target: this.currentTarget,
      blink,
      headX,
      headY,
      headTiltDeg,
      breathScale,
      syncMode,
      fps: this.measuredFps,
      lastDriftMs,
    };
  }
}
