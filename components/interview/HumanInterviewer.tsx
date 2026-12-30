'use client';

import React, { useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Mic,
  Volume2,
  VolumeX,
  Loader2,
  Sparkles,
  Pause,
  Maximize2,
  Minimize2,
  Captions,
  Bot,
} from 'lucide-react';
import { AvatarRenderer } from './AvatarRenderer';
import { CandidateCamera } from './CandidateCamera';
import type { AvatarExpression, LipSyncMode } from '@/lib/avatar/types';
import type { RhubarbViseme } from '@/lib/speech/viseme-timeline';

export type InterviewerVisualState =
  | 'INITIALIZING'
  | 'READY'
  | 'STARTING'
  | 'SPEAKING'
  | 'LISTENING'
  | 'THINKING'
  | 'PAUSED'
  | 'IDLE'
  | 'COMPLETED'
  | 'ERROR';

interface HumanInterviewerProps {
  visualState: InterviewerVisualState;
  interviewerName?: string;
  interviewerRole?: string;
  avatarSrc?: string;
  videoUrl?: string | null;
  spokenText?: string;
  captionText?: string;
  isMuted?: boolean;
  playbackRate?: number;
  onToggleMute?: () => void;
  onChangePlaybackRate?: (rate: number) => void;
  onVideoEnded?: () => void;
  cameraEnabled?: boolean;
  candidateVideoRef?: React.RefObject<HTMLVideoElement | null>;
  onToggleCamera?: () => void;
  candidateName?: string;
}

export function HumanInterviewer({
  visualState,
  interviewerName = 'Mira',
  interviewerRole = 'Senior Technical AI Interviewer • PRISM AI',
  avatarSrc = '/avatars/mira/portrait.jpg',
  videoUrl,
  spokenText = '',
  captionText = '',
  isMuted = false,
  playbackRate = 1.0,
  onToggleMute,
  onChangePlaybackRate,
  onVideoEnded,
  cameraEnabled = false,
  candidateVideoRef,
  onToggleCamera,
  candidateName = 'Candidate',
}: HumanInterviewerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [showCaptions, setShowCaptions] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [telemetry, setTelemetry] = useState<{
    viseme: RhubarbViseme;
    syncMode: LipSyncMode;
    fps: number;
    lastDriftMs: number;
  }>({ viseme: 'X', syncMode: 'idle', fps: 60, lastDriftMs: 0 });

  const isSpeaking = visualState === 'SPEAKING';
  const isListening = visualState === 'LISTENING';
  const isThinking = visualState === 'THINKING';
  const isPaused = visualState === 'PAUSED';

  const expression: AvatarExpression =
    visualState === 'READY' || visualState === 'STARTING'
      ? 'warm_smile'
      : isListening
        ? 'attentive'
        : isThinking
          ? 'thoughtful'
          : visualState === 'COMPLETED'
            ? 'encouraging'
            : 'neutral';

  const handleToggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && containerRef.current) {
        await containerRef.current.requestFullscreen();
        setIsFullscreen(true);
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      setIsFullscreen(false);
    }
  };

  const statusConfig = isSpeaking
    ? {
        label: 'Mira is speaking',
        dotClass: 'bg-blue-400 animate-pulse',
        badgeClass: 'bg-blue-500/20 text-blue-200 border-blue-400/40',
        icon: <Volume2 className="w-3.5 h-3.5 text-blue-300" />,
      }
    : isListening
      ? {
          label: 'Listening to you',
          dotClass: 'bg-emerald-400 animate-pulse',
          badgeClass: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40',
          icon: <Mic className="w-3.5 h-3.5 text-emerald-300" />,
        }
      : isThinking
        ? {
            label: 'Evaluating & thinking...',
            dotClass: 'bg-amber-400 animate-pulse',
            badgeClass: 'bg-amber-500/20 text-amber-200 border-amber-400/40',
            icon: <Loader2 className="w-3.5 h-3.5 text-amber-300 animate-spin" />,
          }
        : isPaused
          ? {
              label: 'Paused',
              dotClass: 'bg-amber-400',
              badgeClass: 'bg-slate-800/80 text-amber-200 border-amber-500/40',
              icon: <Pause className="w-3.5 h-3.5 text-amber-300" />,
            }
          : {
              label: visualState === 'COMPLETED' ? 'Interview Completed' : 'Ready',
              dotClass: 'bg-slate-400',
              badgeClass: 'bg-slate-900/80 text-slate-200 border-slate-600/50',
              icon: <Sparkles className="w-3.5 h-3.5 text-slate-300" />,
            };

  const activeCaption = (captionText || spokenText || '').trim();

  return (
    <div
      ref={containerRef}
      data-testid="mira-video-panel"
      className="relative w-full h-[220px] sm:h-[300px] lg:h-[350px] rounded-2xl overflow-hidden bg-slate-950 border border-slate-700/70 shadow-2xl select-none mx-auto shrink-0"
    >
      {/* Active Speaking / Listening Video-Call Border Ring */}
      <div
        className={`absolute inset-0 rounded-2xl pointer-events-none z-20 transition-all duration-300 ${
          isSpeaking
            ? 'ring-2 ring-blue-400/80 shadow-[inset_0_0_28px_rgba(59,130,246,0.2)]'
            : isListening
              ? 'ring-2 ring-emerald-400/75 shadow-[inset_0_0_24px_rgba(16,185,129,0.16)]'
              : 'ring-1 ring-white/10'
        }`}
      />

      {/* Mira Realistic Canvas / Video Renderer */}
      <AvatarRenderer
        avatarSrc={avatarSrc}
        videoUrl={videoUrl}
        spokenText={spokenText}
        isSpeaking={isSpeaking}
        isListening={isListening}
        isThinking={isThinking}
        isPaused={isPaused}
        expression={expression}
        interviewerName={interviewerName}
        onVideoEnded={onVideoEnded}
        onTelemetry={setTelemetry}
      />

      {/* Subtle vignette for contrast of controls without washing out portrait */}
      <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-transparent pointer-events-none z-10" />

      {/* Top Bar: AI Interviewer Badge + Status + Quick Stage Controls */}
      <div className="absolute top-3 left-3 right-3 z-30 flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-950/80 border border-blue-400/30 backdrop-blur-md text-[11px] font-bold text-blue-200">
            <Bot className="w-3.5 h-3.5 text-blue-400" />
            <span>AI Interviewer</span>
          </div>

          <div
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full border backdrop-blur-md text-[11px] font-semibold shadow-sm ${statusConfig.badgeClass}`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${statusConfig.dotClass}`} />
            {statusConfig.icon}
            <span>{statusConfig.label}</span>
          </div>
        </div>

        {/* Media Controls (Mute, Speed, Captions, Fullscreen) */}
        <div className="flex items-center gap-1.5">
          {onChangePlaybackRate && (
            <select
              aria-label="Speech speed"
              value={playbackRate}
              onChange={(e) => onChangePlaybackRate(Number(e.target.value))}
              className="hidden sm:block px-2 py-1 rounded-lg bg-slate-950/80 border border-slate-700/70 text-[11px] font-semibold text-slate-200 backdrop-blur-md focus:outline-none"
            >
              <option value={0.85}>0.85x</option>
              <option value={1}>1.0x</option>
              <option value={1.15}>1.15x</option>
            </select>
          )}
          {onToggleMute && (
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={isMuted ? 'Unmute Mira' : 'Mute Mira'}
              className={`p-1.5 rounded-lg border backdrop-blur-md transition-colors ${
                isMuted
                  ? 'bg-rose-950/80 border-rose-500/50 text-rose-300'
                  : 'bg-slate-950/80 border-slate-700/70 text-slate-200 hover:text-white'
              }`}
            >
              {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowCaptions((c) => !c)}
            aria-label={showCaptions ? 'Hide subtitles' : 'Show subtitles'}
            className={`p-1.5 rounded-lg border backdrop-blur-md transition-colors ${
              showCaptions
                ? 'bg-blue-950/80 border-blue-500/50 text-blue-200'
                : 'bg-slate-950/80 border-slate-700/70 text-slate-400 hover:text-white'
            }`}
          >
            <Captions className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleToggleFullscreen}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen video'}
            className="p-1.5 rounded-lg bg-slate-950/80 border border-slate-700/70 text-slate-200 hover:text-white backdrop-blur-md transition-colors"
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Synchronized Live Subtitles (centered above bottom bar on sm+, avoiding PiP & Mira's mouth) */}
      {showCaptions && activeCaption && (isSpeaking || isThinking) && (
        <div
          data-testid="mira-live-captions"
          className="hidden sm:flex absolute bottom-16 left-3 right-48 z-25 pointer-events-none justify-start"
        >
          <div className="px-3 py-1.5 rounded-xl bg-slate-950/85 border border-white/10 backdrop-blur-md text-xs text-slate-100 leading-snug line-clamp-2 shadow-lg max-w-2xl">
            {activeCaption}
          </div>
        </div>
      )}

      {/* Bottom Row: Mira Nameplate + Audio Waveform + Candidate PiP */}
      <div className="absolute bottom-3 left-3 right-3 z-30 flex items-end justify-between gap-3 pointer-events-none">
        <div className="flex items-center gap-2.5 pointer-events-auto">
          <div className="px-3 py-1.5 rounded-xl bg-slate-950/80 backdrop-blur-md border border-white/10 shadow-lg">
            <div className="flex items-center gap-2">
              <p className="text-xs sm:text-sm font-bold text-white leading-tight">{interviewerName}</p>
              <span className="text-[9px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 font-medium hidden sm:inline">
                {telemetry.syncMode === 'idle' ? 'Local Viseme Engine' : telemetry.syncMode}
              </span>
            </div>
            <p className="text-[10px] sm:text-[11px] text-slate-300 leading-tight mt-0.5">{interviewerRole}</p>
          </div>

          {isSpeaking && (
            <div className="hidden sm:flex items-center gap-1 px-2.5 py-2 rounded-xl bg-slate-950/80 backdrop-blur-md border border-blue-400/30">
              {[8, 16, 10, 20, 12, 18, 9].map((h, i) => (
                <motion.div
                  key={i}
                  animate={{ height: [4, h, 5, h * 0.7, 4] }}
                  transition={{
                    repeat: Infinity,
                    duration: 0.48 + (i % 3) * 0.14,
                    ease: 'easeInOut',
                  }}
                  className="w-1 rounded-full bg-blue-400"
                />
              ))}
            </div>
          )}
        </div>

        {/* Bottom-right Candidate PiP Preview */}
        {candidateVideoRef && onToggleCamera && (
          <div className="pointer-events-auto">
            <CandidateCamera
              cameraEnabled={cameraEnabled}
              videoRef={candidateVideoRef}
              onToggleCamera={onToggleCamera}
              candidateName={candidateName}
            />
          </div>
        )}
      </div>
    </div>
  );
}
