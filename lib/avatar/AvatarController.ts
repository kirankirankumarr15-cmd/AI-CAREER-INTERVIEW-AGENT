import { ttsEngine } from '@/lib/speech/text-to-speech';
import { sharedAudioSynchronizer } from './AudioSynchronizer';
import { normalizeTextForSpeech } from './VisemeMapper';
import type {
  AvatarExpression,
  AvatarLifecycleState,
  AvatarProviderMode,
  AvatarStatus,
  IAvatarProvider,
  SpeakOptions,
} from './types';

export class AvatarController implements IAvatarProvider {
  private status: AvatarStatus;
  private speechGen = 0;

  constructor(provider: AvatarProviderMode = 'local') {
    this.status = {
      state: 'INITIALIZING',
      expression: 'warm_smile',
      provider,
      syncMode: 'idle',
      initialized: false,
      assetsReady: false,
      speaking: false,
      paused: false,
      error: null,
    };
  }

  public async initialize(): Promise<void> {
    this.status.state = 'INITIALIZING';
    this.status.error = null;
    await this.preload();
    this.status.initialized = true;
    this.status.state = 'READY';
  }

  public async preload(): Promise<void> {
    if (typeof window === 'undefined') {
      this.status.assetsReady = true;
      return;
    }

    try {
      await new Promise<void>((resolve) => {
        const img = new Image();
        img.onload = () => resolve();
        img.onerror = () => resolve();
        img.src = '/avatars/mira/portrait.jpg';
      });
      this.status.assetsReady = true;
    } catch {
      this.status.assetsReady = true;
    }
  }

  public async speak(options: SpeakOptions): Promise<void> {
    this.stop();
    const myGen = ++this.speechGen;
    const cleanText = normalizeTextForSpeech(options.text);

    if (!cleanText) {
      this.listen();
      options.onEnd?.();
      return;
    }

    if (options.muted) {
      this.status.state = 'SPEAKING';
      this.status.speaking = true;
      options.onStart?.();
      setTimeout(() => {
        if (myGen !== this.speechGen) return;
        this.status.speaking = false;
        this.listen();
        options.onEnd?.();
      }, 350);
      return;
    }

    this.status.state = 'SPEAKING';
    this.status.speaking = true;
    this.status.paused = false;

    ttsEngine.speak(
      cleanText,
      () => {
        if (myGen !== this.speechGen) return;
        this.status.speaking = true;
        this.status.syncMode = sharedAudioSynchronizer.sample().syncMode;
        options.onStart?.();
      },
      () => {
        if (myGen !== this.speechGen) return;
        this.status.speaking = false;
        this.status.syncMode = 'idle';
        this.listen();
        options.onEnd?.();
      },
      {
        rate: options.rate ?? 0.98,
        volume: options.volume ?? 1.0,
        lang: options.lang || 'en-IN',
        voiceGender: 'female',
        preferIndianEnglish: true,
      }
    );
  }

  public pause(): void {
    this.status.paused = true;
    this.status.state = 'PAUSED';
    ttsEngine.pause();
  }

  public resume(): void {
    if (!this.status.paused) return;
    this.status.paused = false;
    this.status.state = this.status.speaking ? 'SPEAKING' : 'LISTENING';
    ttsEngine.resume();
  }

  public stop(): void {
    this.speechGen += 1;
    ttsEngine.stop();
    this.status.speaking = false;
    this.status.paused = false;
    this.status.syncMode = 'idle';
    if (this.status.state === 'SPEAKING') {
      this.status.state = 'INTERRUPTED';
    }
  }

  public listen(): void {
    this.status.speaking = false;
    this.status.paused = false;
    this.status.expression = 'attentive';
    this.status.state = 'LISTENING';
  }

  public think(): void {
    this.status.speaking = false;
    this.status.expression = 'thoughtful';
    this.status.state = 'THINKING';
  }

  public complete(): void {
    this.stop();
    this.status.expression = 'encouraging';
    this.status.state = 'COMPLETED';
  }

  public setState(state: AvatarLifecycleState): void {
    this.status.state = state;
  }

  public setExpression(expression: AvatarExpression): void {
    this.status.expression = expression;
  }

  public getStatus(): AvatarStatus {
    return {
      ...this.status,
      syncMode: sharedAudioSynchronizer.sample().syncMode,
    };
  }

  public destroy(): void {
    this.stop();
    this.status.initialized = false;
  }
}
