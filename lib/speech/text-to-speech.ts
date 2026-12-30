import { sharedAudioSynchronizer } from '@/lib/avatar/AudioSynchronizer';
import { normalizeTextForSpeech } from '@/lib/avatar/VisemeMapper';

export interface TTSOptions {
  rate?: number;
  pitch?: number;
  volume?: number;
  voiceURI?: string;
  lang?: string;
  voiceId?: string;
  voiceGender?: 'male' | 'female';
  preferIndianEnglish?: boolean;
}

export class TextToSpeechEngine {
  private synth: SpeechSynthesis | null = null;
  private isSpeaking: boolean = false;
  private currentUtterance: SpeechSynthesisUtterance | null = null;
  private voices: SpeechSynthesisVoice[] = [];
  private resumeInterval: ReturnType<typeof setInterval> | null = null;
  private speakTimeout: ReturnType<typeof setTimeout> | null = null;
  private noStartTimeout: ReturnType<typeof setTimeout> | null = null;
  private activeAudio: HTMLAudioElement | null = null;
  private activeAudioUrl: string | null = null;
  /** Bumped on every new speak() and stop() so a cancelled utterance cannot start the microphone. */
  private generation = 0;
  private remoteTtsCooldownUntil = 0;

  constructor() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      this.synth = window.speechSynthesis;
      this.loadVoices();
      if (this.synth.onvoiceschanged !== undefined) {
        this.synth.onvoiceschanged = () => this.loadVoices();
      }
    }
  }

  private loadVoices() {
    if (!this.synth) return;
    this.voices = this.synth.getVoices();
  }

  public isSupported(): boolean {
    return !!this.synth;
  }

  public getVoices(): SpeechSynthesisVoice[] {
    if (!this.synth) return [];
    const list = this.voices.length > 0 ? this.voices : this.synth.getVoices();
    return list.filter((v) => v.lang?.toLowerCase().startsWith('en'));
  }

  public speak(text: string, onStart?: () => void, onEnd?: () => void, opts: TTSOptions = {}) {
    this.stop();
    const gen = this.generation;

    const cleanText = normalizeTextForSpeech(text || '');
    if (!cleanText) {
      onEnd?.();
      return;
    }

    void this.speakWithElevenLabsOrFallback(cleanText, gen, onStart, onEnd, opts);
  }

  public pause(): void {
    sharedAudioSynchronizer.pause();
    if (this.activeAudio && !this.activeAudio.paused) {
      try { this.activeAudio.pause(); } catch {}
    }
    if (this.synth && this.synth.speaking && !this.synth.paused) {
      try { this.synth.pause(); } catch {}
    }
  }

  public resume(): void {
    sharedAudioSynchronizer.resume();
    if (this.activeAudio && this.activeAudio.paused) {
      void this.activeAudio.play().catch(() => {});
    }
    if (this.synth && this.synth.paused) {
      try { this.synth.resume(); } catch {}
    }
  }

  private async speakWithElevenLabsOrFallback(
    cleanText: string,
    gen: number,
    onStart?: () => void,
    onEnd?: () => void,
    opts: TTSOptions = {}
  ) {
    const remoteDisabled = Date.now() < this.remoteTtsCooldownUntil;
    if (!remoteDisabled && typeof window !== 'undefined' && typeof Audio !== 'undefined') {
      const ctrl = new AbortController();
      const fetchTimer = setTimeout(() => {
        if (!ctrl.signal.aborted) ctrl.abort('tts_timeout');
      }, 850);
      try {
        const res = await fetch('/api/speech/speak', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: cleanText,
            ...(opts.voiceId ? { voiceId: opts.voiceId } : {}),
            ...(opts.lang ? { lang: opts.lang } : {}),
          }),
          signal: ctrl.signal,
        });
        clearTimeout(fetchTimer);

        if (gen !== this.generation) return;
        if (!res.ok) {
          this.remoteTtsCooldownUntil = Date.now() + 60_000;
        } else {
          const blob = await res.blob();
          if (gen !== this.generation) return;
          const url = URL.createObjectURL(blob);
          const audio = new Audio(url);
          audio.playbackRate = opts.rate ?? 1.0;
          audio.volume = Math.max(0, Math.min(1, opts.volume ?? 1.0));
          this.activeAudio = audio;
          this.activeAudioUrl = url;

          const cleanupAudio = () => {
            if (this.activeAudio === audio) this.activeAudio = null;
            if (this.activeAudioUrl === url) {
              URL.revokeObjectURL(url);
              this.activeAudioUrl = null;
            }
          };

          audio.onplay = () => {
            if (gen !== this.generation) return;
            sharedAudioSynchronizer.attachAudioElement(audio);
            this.isSpeaking = true;
            onStart?.();
          };
          audio.onended = () => {
            sharedAudioSynchronizer.stop();
            cleanupAudio();
            if (gen !== this.generation) return;
            this.isSpeaking = false;
            onEnd?.();
          };
          audio.onerror = () => {
            sharedAudioSynchronizer.stop();
            cleanupAudio();
            if (gen !== this.generation) return;
            this.isSpeaking = false;
            this.speakWithBrowserSynth(cleanText, gen, onStart, onEnd, opts);
          };

          await audio.play();
          return;
        }
      } catch {
        clearTimeout(fetchTimer);
        this.remoteTtsCooldownUntil = Date.now() + 60_000;
        if (gen !== this.generation) return;
      }
    }

    this.speakWithBrowserSynth(cleanText, gen, onStart, onEnd, opts);
  }

  private speakWithBrowserSynth(
    cleanText: string,
    gen: number,
    onStart?: () => void,
    onEnd?: () => void,
    opts: TTSOptions = {}
  ) {
    if (!this.synth) {
      onStart?.();
      setTimeout(() => {
        if (gen === this.generation) onEnd?.();
      }, 800);
      return;
    }

    this.clearTimers();
    try { this.synth.cancel(); } catch { /* nothing playing */ }

    if (this.synth.paused) {
      try { this.synth.resume(); } catch {}
    }

    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.rate = opts.rate ?? 0.98;
    utterance.pitch = opts.pitch ?? 1.03;
    utterance.volume = Math.max(0, Math.min(1, opts.volume ?? 1.0));
    utterance.lang = opts.lang ?? (opts.preferIndianEnglish !== false ? 'en-IN' : 'en-US');

    const pickVoice = () => {
      const voices = this.voices.length > 0 ? this.voices : this.synth!.getVoices();
      if (opts.voiceURI) {
        const exact = voices.find((v) => v.voiceURI === opts.voiceURI);
        if (exact) return exact;
      }
      if (opts.voiceGender === 'male') {
        return (
          voices.find(
            (v) =>
              /\b(male|david|mark|daniel|alex|fred|george|rishi|prabhat|guy|andrew|brian|christopher|eric|ryan|roger|steffan)\b/i.test(
                v.name
              ) &&
              !/female/i.test(v.name) &&
              v.lang.startsWith('en')
          ) ||
          voices.find((v) => (v.name.includes('Google') || v.name.includes('Natural')) && v.lang.startsWith('en')) ||
          voices.find((v) => v.lang.startsWith('en-US') || v.lang.startsWith('en-GB') || v.lang.startsWith('en'))
        );
      }
      // Prioritize warm, clear Indian English female voice when available
      if (opts.preferIndianEnglish !== false) {
        const indianFemale = voices.find(
          (v) =>
            (v.lang.toLowerCase() === 'en-in' || /india/i.test(v.name)) &&
            /female|neerja|heera|kalpana|priya|aditi|raveena|google/i.test(v.name) &&
            !/\b(rishi|prabhat|male)\b/i.test(v.name)
        );
        if (indianFemale) return indianFemale;
        const anyIndian = voices.find((v) => v.lang.toLowerCase() === 'en-in' && !/\b(rishi|prabhat|male)\b/i.test(v.name));
        if (anyIndian) return anyIndian;
      }
      return (
        voices.find((v) => /female|neerja|zira|samantha|victoria|jenny|aria|karen|moira|tessa|ava/i.test(v.name) && v.lang.startsWith('en'))
        || voices.find((v) => (v.name.includes('Google') || v.name.includes('Natural')) && v.lang.startsWith('en'))
        || voices.find((v) => v.lang.startsWith('en-US') || v.lang.startsWith('en-GB') || v.lang.startsWith('en'))
      );
    };

    const selected = pickVoice();
    if (selected) {
      utterance.voice = selected;
      utterance.lang = selected.lang || utterance.lang;
    }
    if (opts.voiceGender === 'male' && opts.pitch === undefined && selected && /female|neerja|zira|samantha|victoria|jenny|aria|karen|moira|tessa/i.test(selected.name)) {
      utterance.pitch = 0.85;
    }

    const finish = () => {
      if (gen !== this.generation) return;
      sharedAudioSynchronizer.stop();
      this.isSpeaking = false;
      this.currentUtterance = null;
      this.clearTimers();
      onEnd?.();
    };

    utterance.onstart = () => {
      if (gen !== this.generation) return;
      if (this.noStartTimeout) {
        clearTimeout(this.noStartTimeout);
        this.noStartTimeout = null;
      }
      sharedAudioSynchronizer.startSpeechSynthesisTracking();
      this.isSpeaking = true;
      onStart?.();
      // Chrome workaround: periodically resume during long speech
      if (this.resumeInterval) clearInterval(this.resumeInterval);
      this.resumeInterval = setInterval(() => {
        if (this.synth?.paused) {
          try { this.synth.resume(); } catch {}
        }
        if (this.synth && !this.synth.speaking && !this.synth.paused && this.currentUtterance === utterance) {
          // let onend/onerror handle it naturally
        }
      }, 3000);
    };

    utterance.onboundary = (ev) => {
      if (gen !== this.generation) return;
      if (typeof ev.charIndex === 'number') {
        sharedAudioSynchronizer.recordSpeechBoundary(ev.charIndex);
      }
    };

    utterance.onpause = () => {
      if (gen === this.generation) sharedAudioSynchronizer.pause();
    };

    utterance.onresume = () => {
      if (gen === this.generation) sharedAudioSynchronizer.resume();
    };

    utterance.onend = () => finish();

    utterance.onerror = (e) => {
      if (gen !== this.generation) return;
      if (e.error !== 'canceled' && e.error !== 'interrupted') {
        console.warn('TTS notice/interrupted:', e);
      }
      finish();
    };

    this.currentUtterance = utterance;

    const doSpeak = () => {
      if (gen !== this.generation || this.currentUtterance !== utterance || !this.synth) return;
      // Re-select voice in case voices loaded late
      if (!utterance.voice) {
        const lateVoice = pickVoice();
        if (lateVoice) utterance.voice = lateVoice;
      }
      try {
        // Chrome bug: can be stuck paused
        if (this.synth.paused) {
          try { this.synth.resume(); } catch {}
        }
        this.synth.speak(utterance);
        if (this.synth.paused) {
          try { this.synth.resume(); } catch {}
        }
        // Guard against browsers blocking autoplay or silently dropping speechSynthesis
        if (this.noStartTimeout) clearTimeout(this.noStartTimeout);
        this.noStartTimeout = setTimeout(() => {
          if (gen === this.generation && !this.isSpeaking) {
            console.warn('TTS did not start in time (autoplay policy or unavailable); falling back to text mode.');
            finish();
          }
        }, 2500);
      } catch (err) {
        console.warn('TTS speak error:', err);
        finish();
      }
    };

    // Chrome bug: cancel() immediately followed by speak() can silently drop utterance.
    // Delay slightly, and if voices haven't loaded yet, wait for them.
    const voices = this.synth.getVoices();
    if (voices.length > 0 || this.voices.length > 0) {
      this.speakTimeout = setTimeout(doSpeak, 15);
    } else {
      let fired = false;
      const fireOnce = () => {
        if (fired) return;
        fired = true;
        this.speakTimeout = setTimeout(doSpeak, 15);
      };
      const prev = this.synth.onvoiceschanged;
      const synthRef = this.synth;
      this.synth.onvoiceschanged = (ev) => {
        this.loadVoices();
        if (typeof prev === 'function') prev.call(synthRef, ev);
        fireOnce();
      };
      this.speakTimeout = setTimeout(fireOnce, 120); // fast fallback if voices load slowly
    }
  }

  private clearTimers() {
    if (this.speakTimeout) {
      clearTimeout(this.speakTimeout);
      this.speakTimeout = null;
    }
    if (this.noStartTimeout) {
      clearTimeout(this.noStartTimeout);
      this.noStartTimeout = null;
    }
    if (this.resumeInterval) {
      clearInterval(this.resumeInterval);
      this.resumeInterval = null;
    }
  }

  public stop() {
    this.generation += 1;
    sharedAudioSynchronizer.stop();
    this.clearTimers();
    if (this.activeAudio) {
      try {
        this.activeAudio.pause();
        this.activeAudio.currentTime = 0;
      } catch {}
      this.activeAudio = null;
    }
    if (this.activeAudioUrl) {
      try { URL.revokeObjectURL(this.activeAudioUrl); } catch {}
      this.activeAudioUrl = null;
    }
    if (this.synth) {
      try { this.synth.cancel(); } catch { /* already idle */ }
    }
    this.isSpeaking = false;
    this.currentUtterance = null;
  }

  public getIsSpeaking() { return this.isSpeaking; }
}

export const ttsEngine = new TextToSpeechEngine();
