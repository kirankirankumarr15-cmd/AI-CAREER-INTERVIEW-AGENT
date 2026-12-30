import type { RhubarbViseme } from '@/lib/speech/viseme-timeline';

export type AvatarLifecycleState =
  | 'INITIALIZING'
  | 'READY'
  | 'GREETING'
  | 'SPEAKING'
  | 'LISTENING'
  | 'THINKING'
  | 'PAUSED'
  | 'INTERRUPTED'
  | 'COMPLETED'
  | 'ERROR';

export type AvatarExpression =
  | 'warm_smile'
  | 'neutral'
  | 'attentive'
  | 'thoughtful'
  | 'encouraging';

export type AvatarProviderMode = 'local' | 'cloud-did' | 'sample-demo';

export type LipSyncMode =
  | 'audio-clock+analyser'
  | 'speech-boundary'
  | 'estimated-timeline'
  | 'idle';

export interface VisemeTarget {
  /** Normalized jaw drop: -0.35 (pressed closed for M/B/P) to 1.0 (wide open AH) */
  jawOpen: number;
  /** Horizontal mouth corner stretch: -0.25 (puckered O/OO) to +0.22 (wide EE) */
  lipWidth: number;
  /** Lip rounding factor 0..1 */
  lipRound: number;
  /** Visibility of upper teeth inside aperture 0..1 */
  upperTeeth: number;
  /** Subtle lower lip tuck under upper teeth for F/V 0..1 */
  lowerLipTuck: number;
  /** Instantaneous vocal energy 0..1 */
  energy: number;
}

export interface AvatarFramePose {
  viseme: RhubarbViseme;
  target: VisemeTarget;
  /** 0 = eyes open, 1 = eyes closed */
  blink: number;
  /** Subtle head pose offsets in normalized units */
  headX: number;
  headY: number;
  headTiltDeg: number;
  /** Gentle breathing scale delta */
  breathScale: number;
  syncMode: LipSyncMode;
  fps: number;
  lastDriftMs: number;
}

export interface AvatarStatus {
  state: AvatarLifecycleState;
  expression: AvatarExpression;
  provider: AvatarProviderMode;
  syncMode: LipSyncMode;
  initialized: boolean;
  assetsReady: boolean;
  speaking: boolean;
  paused: boolean;
  error: string | null;
}

export interface SpeakOptions {
  text: string;
  rate?: number;
  volume?: number;
  muted?: boolean;
  lang?: string;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (err: string) => void;
}

export interface IAvatarProvider {
  initialize(): Promise<void>;
  preload(): Promise<void>;
  speak(options: SpeakOptions): Promise<void>;
  pause(): void;
  resume(): void;
  stop(): void;
  listen(): void;
  setExpression(expression: AvatarExpression): void;
  getStatus(): AvatarStatus;
  destroy(): void;
}
