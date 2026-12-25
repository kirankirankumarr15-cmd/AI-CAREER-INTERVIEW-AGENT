'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Mic,
  Square,
  Clock,
  Sparkles,
  AlertCircle,
  RefreshCw,
  ArrowRight,
  MessageSquare,
  Loader2,
  CheckCircle2,
} from 'lucide-react';
import { PracticeTopNav } from '@/components/practice/PracticeTopNav';

const DRILL_PROMPTS = [
  'Tell me about a technical trade-off you made in your Campus Placement Hub project.',
  'Explain how you debugged a difficult production or test failure.',
  'Describe a time you explained a complex technical concept to a non-technical teammate.',
  'Walk me through your strongest project and what you would improve if you rebuilt it.',
];

interface AnalysisResult {
  mode: 'voice' | 'text';
  wordCount: number;
  wpm: number | null;
  totalFillers: number;
  fillerBreakdown: Array<{ word: string; count: number }>;
  communicationScore: number;
  fluency: number;
  grammarAccuracy: number;
  conciseness: number;
  relevance: number;
  strengths: string[];
  weaknesses: string[];
  suggestions: string[];
  improvedAnswer: string;
}

export default function CommunicationLabPage() {
  const [promptIdx, setPromptIdx] = useState(0);
  const [isRecording, setIsRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [transcript, setTranscript] = useState('');
  const [textMode, setTextMode] = useState(false);
  const [textInput, setTextInput] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [bars, setBars] = useState<number[]>(Array(20).fill(15));

  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recognitionRef = useRef<any>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const rafRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const elapsedRef = useRef(0);
  const transcriptRef = useRef('');

  const currentPrompt = DRILL_PROMPTS[promptIdx];

  function cleanupMedia() {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setBars(Array(20).fill(15));
  }

  useEffect(() => {
    return () => cleanupMedia();
  }, []);

  async function runAnalysis(finalTranscript: string, durationSec: number, mode: 'voice' | 'text') {
    if (!finalTranscript.trim()) {
      setError('No speech or text detected. Please try again or switch to Text Mode.');
      return;
    }
    setAnalyzing(true);
    setError(null);
    try {
      const res = await fetch('/api/practice/communication/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: currentPrompt,
          transcript: finalTranscript.trim(),
          durationSeconds: Math.max(1, durationSec),
          mode,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Analysis failed.');
      setResult(data);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to analyze communication drill.');
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleStopRecording() {
    setIsRecording(false);
    const duration = elapsedRef.current;
    const rec = recorderRef.current;

    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
    }

    if (rec && rec.state !== 'inactive') {
      rec.onstop = async () => {
        const blob = new Blob(chunksRef.current, { type: rec.mimeType || 'audio/webm' });
        cleanupMedia();
        let finalText = transcriptRef.current.trim();
        if (!finalText && blob.size > 0) {
          try {
            const fd = new FormData();
            fd.append('audio', blob, 'drill.webm');
            const sttRes = await fetch('/api/speech/transcribe', { method: 'POST', body: fd });
            if (sttRes.ok) {
              const sttData = await sttRes.json();
              finalText = String(sttData.text || sttData.transcript || '').trim();
              setTranscript(finalText);
            }
          } catch {
            // fallback handled below
          }
        }
        await runAnalysis(finalText, duration, 'voice');
      };
      rec.stop();
    } else {
      cleanupMedia();
      await runAnalysis(transcriptRef.current, duration, 'voice');
    }
  }

  async function handleStartDrill() {
    setError(null);
    setResult(null);
    setTranscript('');
    transcriptRef.current = '';
    setElapsed(0);
    elapsedRef.current = 0;

    if (!navigator?.mediaDevices?.getUserMedia) {
      setError('Microphone recording is not supported in this browser. You can switch to Text Mode.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      // Live waveform via Web Audio API
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        audioCtxRef.current = ctx;
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        src.connect(analyser);
        const dataArray = new Uint8Array(analyser.frequencyBinCount);
        const updateWave = () => {
          analyser.getByteFrequencyData(dataArray);
          const nextBars = Array.from({ length: 20 }, (_, i) => {
            const val = dataArray[i % dataArray.length] || 0;
            return Math.max(12, Math.min(100, Math.round((val / 255) * 100)));
          });
          setBars(nextBars);
          rafRef.current = requestAnimationFrame(updateWave);
        };
        updateWave();
      }

      // MediaRecorder
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.start(250);
      recorderRef.current = recorder;

      // Live SpeechRecognition where supported
      const SpeechRec =
        (window as unknown as { SpeechRecognition?: any; webkitSpeechRecognition?: any }).SpeechRecognition ||
        (window as unknown as { webkitSpeechRecognition?: any }).webkitSpeechRecognition;
      if (SpeechRec) {
        const recognition = new SpeechRec();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = 'en-US';
        let finalStr = '';
        recognition.onresult = (event: any) => {
          let interim = '';
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const piece = event.results[i][0].transcript;
            if (event.results[i].isFinal) finalStr += piece + ' ';
            else interim += piece;
          }
          const combined = (finalStr + interim).trim();
          transcriptRef.current = combined;
          setTranscript(combined);
        };
        recognition.onerror = () => {
          // Will fall back to /api/speech/transcribe on stop
        };
        recognition.start();
        recognitionRef.current = recognition;
      }

      setIsRecording(true);
      timerRef.current = setInterval(() => {
        elapsedRef.current += 1;
        setElapsed(elapsedRef.current);
        if (elapsedRef.current >= 60) {
          handleStopRecording();
        }
      }, 1000);
    } catch (err: unknown) {
      cleanupMedia();
      const msg = err instanceof Error ? err.message : '';
      if (/denied|permission|NotAllowedError/i.test(msg)) {
        setError('Microphone permission was denied. Allow microphone access or switch to Text Mode.');
      } else {
        setError('No microphone detected or audio device unavailable. You can switch to Text Mode.');
      }
    }
  }

  function handleNextPrompt() {
    setResult(null);
    setTranscript('');
    setTextInput('');
    setError(null);
    setElapsed(0);
    setPromptIdx((prev) => (prev + 1) % DRILL_PROMPTS.length);
  }

  return (
    <div className="space-y-6 pb-20 animate-fade-in-up max-w-6xl mx-auto">
      <PracticeTopNav />

      <div className="border-b border-slate-200 dark:border-slate-800 pb-5">
        <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
          Communication &amp; Behavioral Lab
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Rehearse structured 60-second responses with real-time filler word and pacing analysis.
        </p>
      </div>

      {error && (
        <div className="rounded-2xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm text-rose-700 dark:text-rose-300 font-medium">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setTextMode(true);
              setError(null);
            }}
            className="px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold"
          >
            Switch to Text Mode
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        {/* Drill Section */}
        <div className="lg:col-span-3 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-8 shadow-sm flex flex-col">
          <div className="flex items-center justify-between mb-6 pb-4 border-b border-slate-100 dark:border-slate-800">
            <h3 className="text-[13px] font-black text-slate-900 dark:text-white uppercase tracking-widest flex items-center gap-2">
              <Mic className={`h-4 w-4 ${isRecording ? 'text-rose-500 animate-pulse' : 'text-emerald-600'}`} />
              60-Second Speaking Drill
            </h3>
            <div className="flex items-center gap-2 text-[11px] font-bold text-slate-500 dark:text-slate-400">
              <Clock className="h-3.5 w-3.5" /> {elapsed}S / 60S
            </div>
          </div>

          <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/50 dark:bg-emerald-950/20 p-6 mb-6">
            <h4 className="text-[11px] font-extrabold text-emerald-700 dark:text-emerald-400 uppercase tracking-widest mb-3 flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5" /> Prompt of the Day:
            </h4>
            <p className="text-[15px] font-bold text-slate-900 dark:text-white leading-relaxed mb-3">
              &quot;{currentPrompt}&quot;
            </p>
            <p className="text-[12px] text-slate-600 dark:text-slate-400 font-medium">
              <strong className="text-emerald-800 dark:text-emerald-300">Challenge:</strong> Rehearse without saying &quot;um&quot;, &quot;like&quot;, or &quot;actually&quot;.
            </p>
          </div>

          {/* Live waveform + transcript / text fallback */}
          <div className="flex-1 mb-6 space-y-4">
            {isRecording && (
              <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-4 space-y-3">
                <div className="flex items-center justify-between text-xs font-bold text-rose-600 dark:text-rose-400">
                  <span className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping" />
                    Recording live audio...
                  </span>
                  <span>{60 - elapsed}s remaining</span>
                </div>
                <div className="flex items-end gap-1 h-12">
                  {bars.map((h, i) => (
                    <div
                      key={i}
                      className="flex-1 bg-emerald-500 rounded-full transition-all duration-75"
                      style={{ height: `${h}%` }}
                    />
                  ))}
                </div>
              </div>
            )}

            {textMode ? (
              <div className="space-y-3">
                <textarea
                  value={textInput}
                  onChange={(e) => setTextInput(e.target.value)}
                  rows={5}
                  placeholder="Type your 60-second response here..."
                  className="w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-4 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setTextMode(false)}
                    className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold"
                  >
                    Use Microphone
                  </button>
                  <button
                    type="button"
                    disabled={analyzing || !textInput.trim()}
                    onClick={() => runAnalysis(textInput, 30, 'text')}
                    className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold"
                  >
                    {analyzing ? 'Analyzing...' : 'Submit Text Answer'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-4 min-h-[100px]">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">
                  Live Transcript
                </p>
                <p className="text-sm text-slate-700 dark:text-slate-300">
                  {transcript || 'Press "Start Voice Drill" below to begin recording. Your speech will appear here.'}
                </p>
              </div>
            )}
          </div>

          {analyzing && (
            <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-emerald-600 dark:text-emerald-400">
              <Loader2 className="w-4 h-4 animate-spin" />
              Analyzing pacing, filler words, and clarity with AI...
            </div>
          )}

          {/* Action Bar */}
          <div className="flex flex-col sm:flex-row items-center justify-between pt-5 border-t border-slate-100 dark:border-slate-800 gap-4">
            <button
              type="button"
              onClick={() => setTextMode((prev) => !prev)}
              className="text-[12px] font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1.5"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              {textMode ? 'Switch to Voice Mode' : 'Switch to Text Mode'}
            </button>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              {result && (
                <button
                  type="button"
                  onClick={handleNextPrompt}
                  className="px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold inline-flex items-center gap-1.5"
                >
                  Next Question <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}

              {!textMode && (
                <button
                  type="button"
                  disabled={analyzing}
                  onClick={isRecording ? handleStopRecording : handleStartDrill}
                  className={`w-full sm:w-auto px-6 py-3 rounded-xl text-white text-[12px] font-bold flex items-center justify-center gap-2 shadow-md transition-all active:scale-95 ${
                    isRecording
                      ? 'bg-rose-600 hover:bg-rose-700 shadow-rose-600/20'
                      : 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/20'
                  }`}
                >
                  {isRecording ? (
                    <>
                      <Square className="h-4 w-4" /> Stop Recording
                    </>
                  ) : result ? (
                    <>
                      <RefreshCw className="h-4 w-4" /> Try Again
                    </>
                  ) : (
                    <>
                      <Mic className="h-4 w-4" /> Start Voice Drill
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Dynamic Filler Word Breakdown & AI Results */}
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-5">
          <div>
            <h3 className="text-[13px] font-black text-slate-900 dark:text-white uppercase tracking-widest">
              Filler Word Breakdown
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {result
                ? `Detected ${result.totalFillers} filler word(s) across ${result.wordCount} words.`
                : 'Complete a drill to see your real-time filler word analysis.'}
            </p>
          </div>

          {result ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 p-3 border border-emerald-200 dark:border-emerald-800">
                  <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">Score</div>
                  <div className="text-2xl font-black text-slate-900 dark:text-white">
                    {result.communicationScore}/100
                  </div>
                </div>
                {result.mode === 'voice' && result.wpm !== null && (
                  <div className="rounded-2xl bg-blue-50 dark:bg-blue-950/30 p-3 border border-blue-200 dark:border-blue-800">
                    <div className="text-[11px] font-bold text-blue-700 dark:text-blue-400">Speed</div>
                    <div className="text-2xl font-black text-slate-900 dark:text-white">
                      {result.wpm} WPM
                    </div>
                  </div>
                )}
              </div>

              {result.fillerBreakdown.length > 0 ? (
                <div className="space-y-2">
                  {result.fillerBreakdown.map((item) => (
                    <div
                      key={item.word}
                      className="flex items-center justify-between rounded-xl bg-slate-50 dark:bg-slate-800/60 px-3 py-2 text-xs"
                    >
                      <span className="font-bold text-slate-800 dark:text-slate-200">&quot;{item.word}&quot;</span>
                      <span className="px-2 py-0.5 rounded-full bg-rose-100 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300 font-bold">
                        {item.count} {item.count === 1 ? 'time' : 'times'}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="w-4 h-4" /> No filler words detected!
                </div>
              )}

              <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/50 p-4 space-y-2 text-xs">
                <p className="font-bold text-slate-900 dark:text-white">AI Improved Version</p>
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{result.improvedAnswer}</p>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/50 dark:bg-emerald-950/20 p-4 text-xs text-slate-600 dark:text-slate-300">
              <p className="font-bold text-emerald-800 dark:text-emerald-300 mb-1">
                Pro Tip: The Power of Silence
              </p>
              Replacing filler words with a brief pause makes candidates appear more confident and structured.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
