interface SpeechRecognitionResultItem {
  transcript: string;
  confidence?: number;
}
interface SpeechRecognitionResult {
  isFinal: boolean;
  [index: number]: SpeechRecognitionResultItem;
  length: number;
}
interface SpeechRecognitionResultList {
  length: number;
  [index: number]: SpeechRecognitionResult;
}
interface SpeechRecognitionEvent {
  resultIndex: number;
  results: SpeechRecognitionResultList;
}
interface SpeechRecognitionErrorEvent {
  error: string;
  message?: string;
}
interface ISpeechRecognition {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives?: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
}

declare global {
  interface Window {
    SpeechRecognition?: new () => ISpeechRecognition;
    webkitSpeechRecognition?: new () => ISpeechRecognition;
  }
}

export type STTResultHandler = (
  text: string,
  meta: { isFinal: boolean; finalText: string; interimText: string }
) => void;

export interface STTOptions {
  lang?: string;
  silenceMs?: number;
  onSilence?: (finalText: string) => void;
  onStateChange?: (listening: boolean) => void;
}

const ERROR_MESSAGES: Record<string, string> = {
  'not-allowed': 'Microphone permission was denied. Please allow microphone access in your browser or type your answer.',
  'service-not-allowed': 'Speech recognition service is blocked by browser settings. Please type your answer.',
  'audio-capture': 'No microphone was detected. Please connect a microphone or type your answer.',
  'network': 'Speech recognition network error. Retrying automatically or you can type your answer.',
};

export class SpeechToTextEngine {
  private recognition: ISpeechRecognition | null = null;
  private isListening: boolean = false;
  private onResultCallback: STTResultHandler | null = null;
  private onErrorCallback: ((error: string) => void) | null = null;
  private onSilenceCallback: ((finalText: string) => void) | null = null;
  private onStateChangeCallback: ((listening: boolean) => void) | null = null;
  private finalTranscript = '';
  private interimTranscript = '';
  private shouldRestart = false;
  private restartTimer: ReturnType<typeof setTimeout> | null = null;
  private silenceTimer: ReturnType<typeof setTimeout> | null = null;
  private silenceMs = 0;

  private createRecognition(lang: string): ISpeechRecognition | null {
    if (typeof window === 'undefined') return null;
    const SpeechRecognitionClass = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognitionClass) return null;

    const rec = new SpeechRecognitionClass();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = lang;

    rec.onstart = () => {
      this.isListening = true;
      this.onStateChangeCallback?.(true);
    };

    rec.onresult = (event: SpeechRecognitionEvent) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const t = res[0]?.transcript || '';
        if (res.isFinal) {
          this.finalTranscript = (this.finalTranscript + ' ' + t).replace(/\s+/g, ' ').trim() + ' ';
        } else {
          interim += t;
        }
      }
      this.interimTranscript = interim;
      const combined = (this.finalTranscript + ' ' + this.interimTranscript).replace(/\s+/g, ' ').trim();

      this.onResultCallback?.(combined, {
        isFinal: interim.length === 0,
        finalText: this.finalTranscript.trim(),
        interimText: this.interimTranscript.trim(),
      });

      this.resetSilenceTimer();
    };

    rec.onerror = (event: SpeechRecognitionErrorEvent) => {
      const code = event.error || 'unknown';
      // Transient errors that can recover via onend restart
      if (code === 'no-speech' || code === 'aborted') {
        return;
      }
      if (code === 'network' && this.shouldRestart) {
        this.onErrorCallback?.(ERROR_MESSAGES.network);
        return;
      }

      console.warn('Speech recognition error:', code);
      this.shouldRestart = false;
      this.isListening = false;
      this.onStateChangeCallback?.(false);
      this.onErrorCallback?.(ERROR_MESSAGES[code] || `Speech recognition error (${code}). You can type your answer below.`);
    };

    rec.onend = () => {
      if (this.shouldRestart) {
        if (this.restartTimer) clearTimeout(this.restartTimer);
        this.restartTimer = setTimeout(() => {
          if (!this.shouldRestart || !this.recognition) return;
          try {
            this.recognition.start();
          } catch {
            this.isListening = false;
            this.onStateChangeCallback?.(false);
          }
        }, 180);
        return;
      }
      this.isListening = false;
      this.onStateChangeCallback?.(false);
    };

    return rec;
  }

  private resetSilenceTimer() {
    if (this.silenceTimer) {
      clearTimeout(this.silenceTimer);
      this.silenceTimer = null;
    }
    if (!this.silenceMs || !this.onSilenceCallback) return;

    const currentText = (this.finalTranscript + ' ' + this.interimTranscript).replace(/\s+/g, ' ').trim();
    if (!currentText) return;

    this.silenceTimer = setTimeout(() => {
      const text = (this.finalTranscript + ' ' + this.interimTranscript).replace(/\s+/g, ' ').trim();
      if (text && this.shouldRestart) {
        this.onSilenceCallback?.(text);
      }
    }, this.silenceMs);
  }

  public isSupported(): boolean {
    if (typeof window === 'undefined') return false;
    return !!(window.SpeechRecognition || window.webkitSpeechRecognition);
  }

  public async checkMicrophoneAvailability(): Promise<{ available: boolean; error?: string }> {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      return { available: this.isSupported() };
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());
      return { available: true };
    } catch (err: any) {
      const name = err?.name || '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        return { available: false, error: ERROR_MESSAGES['not-allowed'] };
      }
      if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        return { available: false, error: ERROR_MESSAGES['audio-capture'] };
      }
      return { available: false, error: 'Unable to access microphone. Please type your answer below.' };
    }
  }

  public start(
    onResult: STTResultHandler,
    onError?: (error: string) => void,
    opts: STTOptions = {}
  ) {
    if (!this.isSupported()) {
      onError?.('Speech recognition is not supported in this browser. Please type your response.');
      return;
    }

    // Ensure no duplicate recognition instances are running
    this.stop();

    this.recognition = this.createRecognition(opts.lang || 'en-US');
    if (!this.recognition) {
      onError?.('Speech recognition could not be initialized.');
      return;
    }

    this.onResultCallback = onResult;
    this.onErrorCallback = onError || null;
    this.onSilenceCallback = opts.onSilence || null;
    this.onStateChangeCallback = opts.onStateChange || null;
    this.silenceMs = opts.silenceMs || 0;
    this.finalTranscript = '';
    this.interimTranscript = '';
    this.shouldRestart = true;

    try {
      this.recognition.start();
      this.isListening = true;
      this.onStateChangeCallback?.(true);
    } catch (e) {
      console.warn('Speech recognition start error:', e);
      this.isListening = false;
      this.onStateChangeCallback?.(false);
      onError?.('Could not start microphone listening. Click "Speak Answer" or type your response.');
    }
  }

  public setTranscript(text: string) {
    this.finalTranscript = text.trim() ? text.trim() + ' ' : '';
    this.interimTranscript = '';
  }

  public stop() {
    this.shouldRestart = false;
    if (this.restartTimer) {
      clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }
    if (this.silenceTimer) {
      clearTimeout(this.silenceTimer);
      this.silenceTimer = null;
    }
    if (this.recognition) {
      try {
        this.recognition.onend = null;
        this.recognition.onerror = null;
        this.recognition.onresult = null;
        this.recognition.stop();
      } catch {}
      this.recognition = null;
    }
    this.isListening = false;
    this.onStateChangeCallback?.(false);
  }

  public abort() {
    this.shouldRestart = false;
    if (this.restartTimer) {
      clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }
    if (this.silenceTimer) {
      clearTimeout(this.silenceTimer);
      this.silenceTimer = null;
    }
    if (this.recognition) {
      try {
        this.recognition.onend = null;
        this.recognition.onerror = null;
        this.recognition.onresult = null;
        this.recognition.abort();
      } catch {}
      this.recognition = null;
    }
    this.isListening = false;
    this.onStateChangeCallback?.(false);
  }

  public getFinalTranscript() {
    return (this.finalTranscript + ' ' + this.interimTranscript).replace(/\s+/g, ' ').trim();
  }

  public getActiveListeningState(): boolean {
    return this.isListening;
  }
}

export const sttEngine = new SpeechToTextEngine();
