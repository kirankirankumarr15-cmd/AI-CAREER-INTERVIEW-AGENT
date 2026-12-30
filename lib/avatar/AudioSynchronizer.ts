'use client';

import type { LipSyncMode } from './types';

export interface RealtimeAudioSample {
  /** Authoritative playback time in ms relative to speech start */
  playbackMs: number;
  /** Total audio duration in ms if known (HTMLAudioElement) */
  durationMs: number | null;
  /** Normalized vocal-band energy 0..1 */
  vocalEnergy: number;
  /** Normalized high-frequency fricative energy 0..1 (for S/SH/F/TH) */
  fricativeEnergy: number;
  /** Last SpeechSynthesis word boundary charIndex if using browser TTS */
  boundaryCharIndex: number | null;
  /** Timestamp (performance.now()) when last boundary event fired */
  boundaryUpdatedAtMs: number | null;
  syncMode: LipSyncMode;
  isPlaying: boolean;
  isPaused: boolean;
}

/**
 * Coordinates the single active AudioContext + AnalyserNode + active speech playback clock
 * so lip synchronization never drifts or spawns duplicate audio streams.
 */
export class AudioSynchronizer {
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private freqBins: Uint8Array<ArrayBuffer> | null = null;
  private connectedAudioEl: HTMLAudioElement | null = null;
  private mediaSource: MediaElementAudioSourceNode | null = null;

  private mode: LipSyncMode = 'idle';
  private activeAudio: HTMLAudioElement | null = null;
  private synthFallbackStartPerfMs = 0;
  private synthPausedAccumMs = 0;
  private synthPausedAtPerfMs: number | null = null;
  private boundaryCharIndex: number | null = null;
  private boundaryUpdatedAtMs: number | null = null;
  private isPlayingState = false;
  private isPausedState = false;

  private ensureAudioGraph(): { ctx: AudioContext; analyser: AnalyserNode } | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.audioCtx) {
      this.audioCtx = new AudioCtx();
      this.analyser = this.audioCtx.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.55;
      this.freqBins = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));
    }

    if (this.audioCtx.state === 'suspended') {
      void this.audioCtx.resume().catch(() => {});
    }

    return this.audioCtx && this.analyser ? { ctx: this.audioCtx, analyser: this.analyser } : null;
  }

  public attachAudioElement(audio: HTMLAudioElement): void {
    this.resetTracking();
    this.activeAudio = audio;
    this.mode = 'audio-clock+analyser';
    this.isPlayingState = true;

    const graph = this.ensureAudioGraph();
    if (!graph) return;

    // A given HTMLAudioElement can only have one MediaElementAudioSourceNode
    if (this.connectedAudioEl !== audio) {
      try {
        if (this.mediaSource) {
          this.mediaSource.disconnect();
        }
        this.mediaSource = graph.ctx.createMediaElementSource(audio);
        this.mediaSource.connect(graph.analyser);
        graph.analyser.connect(graph.ctx.destination);
        this.connectedAudioEl = audio;
      } catch {
        // If CORS or browser graph restriction prevents MediaElementSource, audio still plays cleanly
        // using audio.currentTime as the primary clock.
      }
    }
  }

  public startSpeechSynthesisTracking(): void {
    this.resetTracking();
    this.activeAudio = null;
    this.mode = 'estimated-timeline';
    this.synthFallbackStartPerfMs = performance.now();
    this.isPlayingState = true;
    this.isPausedState = false;
  }

  public recordSpeechBoundary(charIndex: number): void {
    this.mode = 'speech-boundary';
    this.boundaryCharIndex = charIndex;
    this.boundaryUpdatedAtMs = performance.now();
  }

  public pause(): void {
    if (!this.isPlayingState || this.isPausedState) return;
    this.isPausedState = true;
    this.synthPausedAtPerfMs = performance.now();
    if (this.activeAudio && !this.activeAudio.paused) {
      try {
        this.activeAudio.pause();
      } catch {}
    }
  }

  public resume(): void {
    if (!this.isPlayingState || !this.isPausedState) return;
    if (this.synthPausedAtPerfMs !== null) {
      this.synthPausedAccumMs += performance.now() - this.synthPausedAtPerfMs;
      this.synthPausedAtPerfMs = null;
    }
    this.isPausedState = false;
    if (this.activeAudio && this.activeAudio.paused) {
      void this.activeAudio.play().catch(() => {});
    }
  }

  public stop(): void {
    this.resetTracking();
    this.mode = 'idle';
  }

  private resetTracking(): void {
    this.activeAudio = null;
    this.boundaryCharIndex = null;
    this.boundaryUpdatedAtMs = null;
    this.synthPausedAccumMs = 0;
    this.synthPausedAtPerfMs = null;
    this.isPlayingState = false;
    this.isPausedState = false;
  }

  public sample(nowPerfMs = typeof performance !== 'undefined' ? performance.now() : 0): RealtimeAudioSample {
    if (!this.isPlayingState) {
      return {
        playbackMs: 0,
        durationMs: null,
        vocalEnergy: 0,
        fricativeEnergy: 0,
        boundaryCharIndex: null,
        boundaryUpdatedAtMs: null,
        syncMode: 'idle',
        isPlaying: false,
        isPaused: false,
      };
    }

    if (this.activeAudio && this.mode === 'audio-clock+analyser') {
      let vocalEnergy = 0.55;
      let fricativeEnergy = 0.15;

      if (this.analyser && this.freqBins && !this.activeAudio.paused) {
        this.analyser.getByteFrequencyData(this.freqBins);
        const sampleRate = this.audioCtx?.sampleRate || 44100;
        const binHz = sampleRate / this.analyser.fftSize;

        let vocalSum = 0;
        let vocalCount = 0;
        let fricSum = 0;
        let fricCount = 0;

        for (let i = 0; i < this.freqBins.length; i++) {
          const hz = i * binHz;
          const v = this.freqBins[i] / 255;
          if (hz >= 250 && hz <= 3400) {
            vocalSum += v;
            vocalCount++;
          } else if (hz > 3400 && hz <= 8000) {
            fricSum += v;
            fricCount++;
          }
        }

        const rawVocal = vocalCount > 0 ? vocalSum / vocalCount : 0;
        const rawFric = fricCount > 0 ? fricSum / fricCount : 0;
        // Apply crisp noise-gate so pauses in speech audio close the mouth cleanly
        vocalEnergy = rawVocal < 0.045 ? 0 : Math.min(1, rawVocal * 2.3);
        fricativeEnergy = rawFric < 0.035 ? 0 : Math.min(1, rawFric * 2.5);
      } else if (this.activeAudio.paused) {
        vocalEnergy = 0;
        fricativeEnergy = 0;
      }

      const dur = Number.isFinite(this.activeAudio.duration) && this.activeAudio.duration > 0
        ? this.activeAudio.duration * 1000
        : null;

      return {
        playbackMs: this.activeAudio.currentTime * 1000,
        durationMs: dur,
        vocalEnergy,
        fricativeEnergy,
        boundaryCharIndex: null,
        boundaryUpdatedAtMs: null,
        syncMode: 'audio-clock+analyser',
        isPlaying: !this.activeAudio.ended,
        isPaused: this.activeAudio.paused,
      };
    }

    const pausedDelta = this.synthPausedAtPerfMs !== null ? nowPerfMs - this.synthPausedAtPerfMs : 0;
    const elapsedMs = Math.max(0, nowPerfMs - this.synthFallbackStartPerfMs - this.synthPausedAccumMs - pausedDelta);

    return {
      playbackMs: elapsedMs,
      durationMs: null,
      vocalEnergy: this.isPausedState ? 0 : 0.72,
      fricativeEnergy: 0.2,
      boundaryCharIndex: this.boundaryCharIndex,
      boundaryUpdatedAtMs: this.boundaryUpdatedAtMs,
      syncMode: this.mode,
      isPlaying: this.isPlayingState,
      isPaused: this.isPausedState,
    };
  }

  public destroy(): void {
    this.stop();
    try {
      if (this.mediaSource) this.mediaSource.disconnect();
      if (this.analyser) this.analyser.disconnect();
      if (this.audioCtx && this.audioCtx.state !== 'closed') {
        void this.audioCtx.close().catch(() => {});
      }
    } catch {}
    this.mediaSource = null;
    this.analyser = null;
    this.audioCtx = null;
    this.connectedAudioEl = null;
    this.freqBins = null;
  }
}

export const sharedAudioSynchronizer = new AudioSynchronizer();
