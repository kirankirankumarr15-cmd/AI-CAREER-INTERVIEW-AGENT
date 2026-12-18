'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Mic, Volume2, Loader2, Sparkles } from 'lucide-react';
import {
  buildVisemeTimeline,
  getVisemeAtTime,
  type RhubarbViseme,
} from '@/lib/speech/viseme-timeline';

export type InterviewerVisualState = 'STARTING' | 'SPEAKING' | 'LISTENING' | 'THINKING' | 'IDLE' | 'COMPLETED';

interface HumanInterviewerProps {
  visualState: InterviewerVisualState;
  interviewerName?: string;
  interviewerRole?: string;
  avatarSrc?: string;
  videoUrl?: string | null;
  spokenText?: string;
  onVideoEnded?: () => void;
}

const VISEME_SHAPES: Record<
  RhubarbViseme,
  { width: string; height: string; borderRadius: string; opacity: number }
> = {
  X: { width: '5.5%', height: '0.6%', borderRadius: '9999px', opacity: 0.12 },
  A: { width: '5.8%', height: '0.7%', borderRadius: '9999px', opacity: 0.28 },
  B: { width: '6.2%', height: '1.3%', borderRadius: '9999px', opacity: 0.34 },
  C: { width: '6.4%', height: '1.9%', borderRadius: '45%', opacity: 0.42 },
  D: { width: '6.0%', height: '2.7%', borderRadius: '50%', opacity: 0.52 },
  E: { width: '4.6%', height: '2.2%', borderRadius: '50%', opacity: 0.48 },
  F: { width: '3.6%', height: '1.8%', borderRadius: '50%', opacity: 0.46 },
  G: { width: '6.0%', height: '1.1%', borderRadius: '35%', opacity: 0.36 },
  H: { width: '6.6%', height: '1.6%', borderRadius: '40%', opacity: 0.4 },
};

export function HumanInterviewer({
  visualState,
  interviewerName = 'AI Interviewer',
  interviewerRole = 'Senior Technical & HR Panelist',
  avatarSrc = 'https://create-images-results.d-id.com/DefaultPresenters/Noelle_f/image.jpeg',
  videoUrl,
  spokenText = '',
  onVideoEnded,
}: HumanInterviewerProps) {
  const [isBlinking, setIsBlinking] = useState(false);
  const [imgError, setImgError] = useState(false);
  const [activeViseme, setActiveViseme] = useState<RhubarbViseme>('X');

  const isSpeaking = visualState === 'SPEAKING';
  const isListening = visualState === 'LISTENING';
  const isThinking = visualState === 'THINKING';

  const visemeTimeline = useMemo(() => buildVisemeTimeline(spokenText), [spokenText]);

  // Audio-timestamp synchronized viseme playback
  useEffect(() => {
    if (!isSpeaking || videoUrl || visemeTimeline.length === 0) {
      setActiveViseme('X');
      return;
    }

    let rafId = 0;
    const startTime = performance.now();

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const nextViseme = getVisemeAtTime(visemeTimeline, elapsed);
      setActiveViseme(nextViseme);
      const lastCue = visemeTimeline[visemeTimeline.length - 1];
      if (lastCue && elapsed < lastCue.timeMs + lastCue.durationMs) {
        rafId = requestAnimationFrame(tick);
      } else {
        setActiveViseme('X');
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      setActiveViseme('X');
    };
  }, [isSpeaking, videoUrl, visemeTimeline]);

  // Natural periodic eye blinking (every 3.2s - 5.2s)
  useEffect(() => {
    let blinkTimeout: ReturnType<typeof setTimeout>;
    let resetTimeout: ReturnType<typeof setTimeout>;

    const scheduleBlink = () => {
      const delay = 3200 + Math.random() * 2000;
      blinkTimeout = setTimeout(() => {
        setIsBlinking(true);
        resetTimeout = setTimeout(() => {
          setIsBlinking(false);
          scheduleBlink();
        }, 140);
      }, delay);
    };

    scheduleBlink();
    return () => {
      clearTimeout(blinkTimeout);
      clearTimeout(resetTimeout);
    };
  }, []);

  const statusConfig = isSpeaking
    ? {
        label: 'Speaking',
        dotClass: 'bg-blue-400 animate-pulse',
        badgeClass: 'bg-blue-500/20 text-blue-200 border-blue-400/30',
        icon: <Volume2 className="w-3.5 h-3.5 text-blue-300" />,
      }
    : isListening
      ? {
          label: 'Listening to you',
          dotClass: 'bg-emerald-400 animate-pulse',
          badgeClass: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/30',
          icon: <Mic className="w-3.5 h-3.5 text-emerald-300" />,
        }
      : isThinking
        ? {
            label: 'Thinking...',
            dotClass: 'bg-amber-400 animate-pulse',
            badgeClass: 'bg-amber-500/20 text-amber-200 border-amber-400/30',
            icon: <Loader2 className="w-3.5 h-3.5 text-amber-300 animate-spin" />,
          }
        : {
            label: 'Ready',
            dotClass: 'bg-slate-400',
            badgeClass: 'bg-slate-800/70 text-slate-200 border-slate-600/40',
            icon: <Sparkles className="w-3.5 h-3.5 text-slate-300" />,
          };

  return (
    <div className="relative w-full h-full min-h-[260px] rounded-2xl overflow-hidden bg-slate-900 border border-slate-700/60 shadow-2xl select-none">
      {/* Corporate Office Ambient Depth Layer */}
      <div className="absolute inset-0 bg-gradient-to-b from-slate-800/40 via-transparent to-slate-950/80 z-10 pointer-events-none" />

      {/* Active Speaking / Listening Video-Call Border Ring */}
      <div
        className={`absolute inset-0 rounded-2xl pointer-events-none z-20 transition-all duration-300 ${
          isSpeaking
            ? 'ring-2 ring-blue-400/80 shadow-[inset_0_0_30px_rgba(59,130,246,0.22)]'
            : isListening
              ? 'ring-2 ring-emerald-400/75 shadow-[inset_0_0_25px_rgba(16,185,129,0.18)]'
              : 'ring-1 ring-white/10'
        }`}
      />

      {/* Realistic Human Interviewer Portrait with Subtle Lifelike Motion */}
      <motion.div
        animate={
          isSpeaking
            ? {
                scale: [1.01, 1.025, 1.015, 1.022, 1.01],
                y: [0, -2, 0.5, -1.5, 0],
                rotate: [0, 0.3, -0.2, 0.25, 0],
              }
            : isListening
              ? {
                  scale: [1.02, 1.028, 1.02],
                  y: [0, 1.5, 0],
                  rotate: [0, -0.35, 0],
                }
              : {
                  scale: [1, 1.008, 1],
                  y: [0, -1, 0],
                }
        }
        transition={{
          repeat: Infinity,
          duration: isSpeaking ? 2.4 : isListening ? 3.2 : 5,
          ease: 'easeInOut',
        }}
        className="relative w-full h-full flex items-center justify-center bg-slate-900"
      >
        {videoUrl ? (
          <video
            key={videoUrl}
            src={videoUrl}
            autoPlay
            playsInline
            onEnded={onVideoEnded}
            className="w-full h-full object-cover object-top"
          />
        ) : !imgError ? (
          <img
            src={avatarSrc}
            alt={interviewerName}
            onError={() => setImgError(true)}
            className="w-full h-full object-cover object-top"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-slate-800 to-slate-900 text-slate-300">
            <div className="w-24 h-24 rounded-full bg-blue-600/20 border border-blue-400/40 flex items-center justify-center text-2xl font-bold text-blue-300 mb-3">
              AI
            </div>
            <p className="text-sm font-medium">{interviewerName}</p>
          </div>
        )}

        {/* Subtle Eye-Blink Overlay (positioned over upper-middle face region) */}
        {isBlinking && !imgError && (
          <div
            aria-hidden="true"
            className="absolute top-[28%] left-[42%] w-[16%] h-[4%] rounded-full bg-black/25 blur-[2px] pointer-events-none transition-opacity duration-75"
          />
        )}

        {/* Viseme-Synchronized Mouth Shape Overlay (stops cleanly on listening/idle) */}
        {isSpeaking && !videoUrl && !imgError && (
          <div
            aria-hidden="true"
            style={{
              width: VISEME_SHAPES[activeViseme].width,
              height: VISEME_SHAPES[activeViseme].height,
              borderRadius: VISEME_SHAPES[activeViseme].borderRadius,
              opacity: VISEME_SHAPES[activeViseme].opacity,
            }}
            className="absolute top-[43.5%] left-[47%] bg-rose-950/80 blur-[1px] pointer-events-none transition-all duration-75"
          />
        )}
      </motion.div>

      {/* Top-Right Status Badge */}
      <div className="absolute top-3.5 right-3.5 z-30">
        <div
          className={`flex items-center gap-2 px-3 py-1.5 rounded-full border backdrop-blur-md text-xs font-medium shadow-sm ${statusConfig.badgeClass}`}
        >
          <span className={`w-2 h-2 rounded-full ${statusConfig.dotClass}`} />
          {statusConfig.icon}
          <span>{statusConfig.label}</span>
        </div>
      </div>

      {/* Bottom-Left Nameplate & Audio Waveform (Google Meet / Teams style) */}
      <div className="absolute bottom-3.5 left-3.5 right-3.5 z-30 flex items-end justify-between gap-4 pointer-events-none">
        <div className="px-3.5 py-2 rounded-xl bg-slate-950/75 backdrop-blur-md border border-white/10 shadow-lg">
          <p className="text-sm font-semibold text-white leading-tight">{interviewerName}</p>
          <p className="text-[11px] text-slate-300 leading-tight mt-0.5">{interviewerRole}</p>
        </div>

        {/* Live Speech Waveform */}
        {isSpeaking && (
          <div className="flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-950/75 backdrop-blur-md border border-blue-400/30">
            {[10, 18, 12, 22, 14, 19, 11].map((h, i) => (
              <motion.div
                key={i}
                animate={{ height: [5, h, 6, h * 0.75, 5] }}
                transition={{
                  repeat: Infinity,
                  duration: 0.5 + (i % 3) * 0.15,
                  ease: 'easeInOut',
                }}
                className="w-1 rounded-full bg-blue-400"
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
