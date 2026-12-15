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

export type STTMode = 'webspeech' | 'recorder';

export interface STTOptions {
  lang?: string;
  silenceMs?: number;
  onSilence?: (finalText: string) => void;
  onStateChange?: (listening: boolean) => void;
  onModeChange?: (mode: STTMode, notice?: string) => void;
}

const ERROR_MESSAGES: Record<string, string> = {
  'not-allowed': 'Microphone permission was denied. Please allow microphone access in your browser or type your answer.',
  'service-not-allowed': 'Browser speech service is blocked; switching to studio microphone recording.',
  'audio-capture': 'No microphone was detected. Please connect a microphone or type your answer.',
  'network': 'Live browser captions unavailable; recording your microphone directly instead.',
};

export class SpeechToTextEngine {
  private recognition: ISpeechRecognition | null = null;
  private isListening: boolean = false;
  private mode: STTMode = 'webspeech';
  private forceRecorder = false;

  private onResultCallback: STTResultHandler | null = null;
  private onErrorCallback: ((error: string) => void) | null = null;
  private onSilenceCallback: ((finalText: string) => void) | null = null;
  private onStateChangeCallback: ((listening: boolean) => void) | null = null;
  private onModeChangeCallback: ((mode: STTMode, notice?: string) => void) | null = null;

  private finalTranscript = '';
  private sessionFinalTranscript = '';
  private interimTranscript = '';
  private shouldRestart = false;
  private restartTimer: ReturnType<typeof setTimeout> | null = null;
  private silenceTimer: ReturnType<typeof setTimeout> | null = null;
  private silenceMs = 0;

  // MediaRecorder fallback state
  private mediaStream: MediaStream | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private recordedChunks: Blob[] = [];
  private audioCtx: AudioContext | null = null;
  private vadInterval: ReturnType<typeof setInterval> | null = null;
  private hasSpokenInRecording = false;
  private lastVoiceAt = 0;
  private recorderStartedAt = 0;
  private isTranscribing = false;

  private hasWebSpeech(): boolean {
    if (typeof window === 'undefined') return false;
    return !!(window.SpeechRecognition || window.webkitSpeechRecognition);
  }

  private hasMediaRecorder(): boolean {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
    return typeof navigator.mediaDevices?.getUserMedia === 'function' && typeof MediaRecorder !== 'undefined';
  }

  public isSupported(): boolean {
    return this.hasWebSpeech() || this.hasMediaRecorder();
  }

  public getMode(): STTMode {
    return this.mode;
  }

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
      let sessionFinal = '';
      let interim = '';
      for (let i = 0; i < event.results.length; i++) {
        const res = event.results[i];
        const t = (res[0]?.transcript || '').trim();
        if (!t) continue;
        if (res.isFinal) {
          sessionFinal += (sessionFinal ? ' ' : '') + t;
        } else {
          interim += (interim ? ' ' : '') + t;
        }
      }
      this.sessionFinalTranscript = sessionFinal;
      this.interimTranscript = interim;
      const fullFinal = [this.finalTranscript.trim(), sessionFinal].filter(Boolean).join(' ').trim();
      const combined = [fullFinal, interim].filter(Boolean).join(' ').trim();

      this.onResultCallback?.(combined, {
        isFinal: interim.length === 0,
        finalText: fullFinal,
        interimText: interim,
      });

      this.resetSilenceTimer();
    };

    rec.onerror = (event: SpeechRecognitionErrorEvent) => {
      const code = event.error || 'unknown';
      if (code === 'no-speech' || code === 'aborted') {
        return;
      }

      // If Web Speech API cannot reach Google Speech servers (very common in Brave/Edge/Electron/proxies),
      // seamlessly fall back to MediaRecorder + Gemini /api/speech/transcribe.
      if ((code === 'network' || code === 'service-not-allowed') && this.hasMediaRecorder()) {
        console.warn(`[STT] Web Speech "${code}" error — switching to MediaRecorder + Gemini transcription.`);
        this.forceRecorder = true;
        this.stopRecognitionOnly();
        this.startRecorderFallback();
        return;
      }

      console.warn('Speech recognition error:', code);
      this.shouldRestart = false;
      this.isListening = false;
      this.onStateChangeCallback?.(false);
      this.onErrorCallback?.(ERROR_MESSAGES[code] || `Speech recognition error (${code}). You can type your answer below.`);
    };

    rec.onend = () => {
      if (this.sessionFinalTranscript) {
        this.finalTranscript = [this.finalTranscript.trim(), this.sessionFinalTranscript].filter(Boolean).join(' ').trim();
        this.sessionFinalTranscript = '';
      }
      if (this.shouldRestart && this.mode === 'webspeech') {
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
      if (this.mode === 'webspeech') {
        this.isListening = false;
        this.onStateChangeCallback?.(false);
      }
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

  private async startRecorderFallback() {
    if (!this.hasMediaRecorder()) {
      this.isListening = false;
      this.onStateChangeCallback?.(false);
      this.onErrorCallback?.('Audio recording is not supported in this browser. Please type your answer below.');
      return;
    }

    this.cleanupRecorder();
    this.mode = 'recorder';
    this.onModeChangeCallback?.('recorder', 'Listening via microphone recorder — speak clearly, then click "Stop & Transcribe" or "Submit Answer".');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      this.mediaStream = stream;
      this.recordedChunks = [];
      this.hasSpokenInRecording = false;
      this.recorderStartedAt = Date.now();
      this.lastVoiceAt = Date.now();

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : (MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : '');

      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      this.mediaRecorder = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          this.recordedChunks.push(e.data);
        }
      };

      recorder.start(250);
      this.isListening = true;
      this.onStateChangeCallback?.(true);

      // Monitor voice activity so we know when the student has spoken and paused
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          this.audioCtx = new AudioCtx();
          const source = this.audioCtx.createMediaStreamSource(stream);
          const analyser = this.audioCtx.createAnalyser();
          analyser.fftSize = 512;
          source.connect(analyser);
          const data = new Uint8Array(analyser.frequencyBinCount);

          this.vadInterval = setInterval(() => {
            if (!this.isListening || this.mode !== 'recorder') return;
            analyser.getByteTimeDomainData(data);
            let sum = 0;
            for (let i = 0; i < data.length; i++) {
              const v = (data[i] - 128) / 128;
              sum += v * v;
            }
            const rms = Math.sqrt(sum / data.length);
            const now = Date.now();
            if (rms > 0.025) {
              this.hasSpokenInRecording = true;
              this.lastVoiceAt = now;
            } else if (
              this.silenceMs > 0 &&
              this.hasSpokenInRecording &&
              now - this.recorderStartedAt > 1500 &&
              now - this.lastVoiceAt > this.silenceMs &&
              !this.isTranscribing
            ) {
              void this.finishRecorderAndNotify(true);
            }
          }, 200);
        }
      } catch {
        // VAD is optional; manual Stop / Submit still transcribes
      }
    } catch (err: unknown) {
      const name = (err as { name?: string })?.name || '';
      this.isListening = false;
      this.onStateChangeCallback?.(false);
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        this.onErrorCallback?.(ERROR_MESSAGES['not-allowed']);
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        this.onErrorCallback?.(ERROR_MESSAGES['audio-capture']);
      } else {
        this.onErrorCallback?.('Unable to access microphone. Please type your answer below.');
      }
    }
  }

  private async finishRecorderAndNotify(triggerSilenceCallback: boolean): Promise<string> {
    if (this.isTranscribing) return this.getFinalTranscript();
    this.isTranscribing = true;
    try {
      try {
        const text = await this.transcribeRecordedChunks();
        if (text) {
          this.finalTranscript = (this.finalTranscript + ' ' + text).replace(/\s+/g, ' ').trim() + ' ';
          this.interimTranscript = '';
          const combined = this.finalTranscript.trim();
          this.onResultCallback?.(combined, {
            isFinal: true,
            finalText: combined,
            interimText: '',
          });
          if (triggerSilenceCallback) {
            this.onSilenceCallback?.(combined);
          }
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Audio transcription failed.';
        this.onErrorCallback?.(
          message.includes('Audio transcription failed')
            ? 'Voice transcription was unavailable. Please type or retry your answer.'
            : message
        );
      }
      return this.finalTranscript.trim();
    } finally {
      this.isTranscribing = false;
    }
  }

  private async transcribeRecordedChunks(): Promise<string> {
    const recorder = this.mediaRecorder;
    if (!recorder) return '';

    const blob = await new Promise<Blob | null>((resolve) => {
      if (recorder.state === 'inactive') {
        resolve(this.recordedChunks.length > 0 ? new Blob(this.recordedChunks, { type: recorder.mimeType || 'audio/webm' }) : null);
        return;
      }
      recorder.onstop = () => {
        const result = this.recordedChunks.length > 0
          ? new Blob(this.recordedChunks, { type: recorder.mimeType || 'audio/webm' })
          : null;
        resolve(result);
      };
      try {
        recorder.stop();
      } catch {
        resolve(null);
      }
    });

    this.cleanupRecorder();
    this.isListening = false;
    this.onStateChangeCallback?.(false);

    if (!blob || blob.size < 400) return '';

    const formData = new FormData();
    formData.append('audio', blob, 'answer.webm');

    const res = await fetch('/api/speech/transcribe', {
      method: 'POST',
      body: formData,
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Could not transcribe recorded audio.');
    }

    const data = await res.json();
    return typeof data.transcript === 'string' ? data.transcript.trim() : '';
  }

  private cleanupRecorder() {
    if (this.vadInterval) {
      clearInterval(this.vadInterval);
      this.vadInterval = null;
    }
    if (this.audioCtx) {
      try { void this.audioCtx.close(); } catch {}
      this.audioCtx = null;
    }
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      try { this.mediaRecorder.stop(); } catch {}
    }
    this.mediaRecorder = null;
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((t) => t.stop());
      this.mediaStream = null;
    }
  }

  public async checkMicrophoneAvailability(): Promise<{ available: boolean; error?: string }> {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      return { available: this.isSupported() };
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());
      return { available: true };
    } catch (err: unknown) {
      const name = (err as { name?: string })?.name || '';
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

    this.stop();

    this.onResultCallback = onResult;
    this.onErrorCallback = onError || null;
    this.onSilenceCallback = opts.onSilence || null;
    this.onStateChangeCallback = opts.onStateChange || null;
    this.onModeChangeCallback = opts.onModeChange || null;
    this.silenceMs = opts.silenceMs || 0;
    this.finalTranscript = '';
    this.sessionFinalTranscript = '';
    this.interimTranscript = '';
    this.shouldRestart = true;

    if (this.forceRecorder || !this.hasWebSpeech()) {
      void this.startRecorderFallback();
      return;
    }

    this.mode = 'webspeech';
    this.recognition = this.createRecognition(opts.lang || 'en-US');
    if (!this.recognition) {
      void this.startRecorderFallback();
      return;
    }

    try {
      this.recognition.start();
      this.isListening = true;
      this.onStateChangeCallback?.(true);
    } catch (e) {
      console.warn('Speech recognition start error, falling back to recorder:', e);
      this.stopRecognitionOnly();
      void this.startRecorderFallback();
    }
  }

  public async stopAndTranscribe(): Promise<string> {
    this.shouldRestart = false;
    if (this.mode === 'recorder' && this.mediaRecorder) {
      try {
        return await this.finishRecorderAndNotify(false);
      } catch (err) {
        this.onErrorCallback?.(err instanceof Error ? err.message : 'Audio transcription failed.');
        return this.getFinalTranscript();
      }
    }
    this.stop();
    return this.getFinalTranscript();
  }

  public setTranscript(text: string) {
    this.finalTranscript = text.trim() ? text.trim() + ' ' : '';
    this.interimTranscript = '';
  }

  private stopRecognitionOnly() {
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
  }

  public stop() {
    this.shouldRestart = false;
    this.stopRecognitionOnly();
    this.cleanupRecorder();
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
    this.cleanupRecorder();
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
