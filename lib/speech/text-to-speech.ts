export interface TTSOptions {
  rate?: number;
  pitch?: number;
  volume?: number;
  voiceURI?: string;
  lang?: string;
}

export class TextToSpeechEngine {
  private synth: SpeechSynthesis | null = null;
  private isSpeaking: boolean = false;
  private currentUtterance: SpeechSynthesisUtterance | null = null;
  private voices: SpeechSynthesisVoice[] = [];
  private resumeInterval: ReturnType<typeof setInterval> | null = null;
  private speakTimeout: ReturnType<typeof setTimeout> | null = null;
  private noStartTimeout: ReturnType<typeof setTimeout> | null = null;
  /** Bumped on every new speak() and stop() so a cancelled utterance cannot start the microphone. */
  private generation = 0;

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
    const gen = ++this.generation;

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

    const cleanText = (text || '').trim();
    if (!cleanText) {
      onEnd?.();
      return;
    }

    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.rate = opts.rate ?? 0.96;
    utterance.pitch = opts.pitch ?? 1.0;
    utterance.volume = opts.volume ?? 1.0;
    utterance.lang = opts.lang ?? 'en-US';

    const pickVoice = () => {
      const voices = this.voices.length > 0 ? this.voices : this.synth!.getVoices();
      return (opts.voiceURI && voices.find((v) => v.voiceURI === opts.voiceURI))
        || voices.find((v) => (v.name.includes('Google') || v.name.includes('Natural') || v.name.includes('Samantha') || v.name.includes('Daniel') || v.name.includes('Alex')) && v.lang.startsWith('en'))
        || voices.find((v) => v.lang.startsWith('en-US') || v.lang.startsWith('en-GB') || v.lang.startsWith('en'));
    };

    const selected = pickVoice();
    if (selected) utterance.voice = selected;

    const finish = () => {
      if (gen !== this.generation) return;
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
      this.isSpeaking = true;
      onStart?.();
      // Chrome workaround: periodically resume during long speech
      if (this.resumeInterval) clearInterval(this.resumeInterval);
      this.resumeInterval = setInterval(() => {
        if (this.synth?.paused) {
          try { this.synth.resume(); } catch {}
        }
        // Some Chrome builds stop speaking silently; nudge if stuck
        if (this.synth && !this.synth.speaking && !this.synth.paused && this.currentUtterance === utterance) {
          // let onend/onerror handle it naturally
        }
      }, 3000);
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
      this.speakTimeout = setTimeout(doSpeak, 60);
    } else {
      let fired = false;
      const fireOnce = () => {
        if (fired) return;
        fired = true;
        this.speakTimeout = setTimeout(doSpeak, 60);
      };
      const prev = this.synth.onvoiceschanged;
      const synthRef = this.synth;
      this.synth.onvoiceschanged = (ev) => {
        this.loadVoices();
        if (typeof prev === 'function') prev.call(synthRef, ev);
        fireOnce();
      };
      this.speakTimeout = setTimeout(fireOnce, 1000); // fallback if voices never load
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
    this.clearTimers();
    if (this.synth) {
      try { this.synth.cancel(); } catch { /* already idle */ }
    }
    this.isSpeaking = false;
    this.currentUtterance = null;
  }

  public getIsSpeaking() { return this.isSpeaking; }
}

export const ttsEngine = new TextToSpeechEngine();
