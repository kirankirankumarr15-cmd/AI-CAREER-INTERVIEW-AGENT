'use client';

import React, { useEffect, useRef, useState } from 'react';
import { LipSyncEngine } from '@/lib/avatar/LipSyncEngine';
import { sharedAudioSynchronizer } from '@/lib/avatar/AudioSynchronizer';
import type { AvatarExpression, LipSyncMode } from '@/lib/avatar/types';
import type { RhubarbViseme } from '@/lib/speech/viseme-timeline';

export interface AvatarRendererProps {
  avatarSrc?: string;
  videoUrl?: string | null;
  spokenText: string;
  isSpeaking: boolean;
  isListening: boolean;
  isThinking: boolean;
  isPaused: boolean;
  expression: AvatarExpression;
  interviewerName?: string;
  onVideoEnded?: () => void;
  onTelemetry?: (info: { viseme: RhubarbViseme; syncMode: LipSyncMode; fps: number; lastDriftMs: number }) => void;
}

// Calibrated normalized landmarks on /avatars/mira/portrait.jpg (1600x900)
const MIRA_LANDMARKS = {
  mouthCenterX: 0.499,
  mouthLeftX: 0.458,
  mouthRightX: 0.539,
  upperLipEdgeY: 0.470,
  lowerLipTopY: 0.496,
  chinEndY: 0.592,
  leftEye: { cx: 0.456, cy: 0.291, rx: 0.023, ry: 0.017, lidSampleY: 0.268 },
  rightEye: { cx: 0.556, cy: 0.304, rx: 0.022, ry: 0.016, lidSampleY: 0.281 },
};

function sampleAvgHex(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  fallback: string
): string {
  try {
    const data = ctx.getImageData(
      Math.max(0, Math.floor(sx)),
      Math.max(0, Math.floor(sy)),
      Math.max(1, Math.floor(sw)),
      Math.max(1, Math.floor(sh))
    ).data;
    let r = 0, g = 0, b = 0, count = 0;
    for (let i = 0; i < data.length; i += 4) {
      r += data[i];
      g += data[i + 1];
      b += data[i + 2];
      count++;
    }
    if (count === 0) return fallback;
    return `rgb(${Math.round(r / count)}, ${Math.round(g / count)}, ${Math.round(b / count)})`;
  } catch {
    return fallback;
  }
}

export function AvatarRenderer({
  avatarSrc = '/avatars/mira/portrait.jpg',
  videoUrl,
  spokenText,
  isSpeaking,
  isListening,
  isThinking,
  isPaused,
  expression,
  interviewerName = 'Mira',
  onVideoEnded,
  onTelemetry,
}: AvatarRendererProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const offscreenRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<LipSyncEngine>(new LipSyncEngine());

  const [imgReady, setImgReady] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [diag, setDiag] = useState<{
    viseme: RhubarbViseme;
    syncMode: LipSyncMode;
    fps: number;
    jawOpen: number;
  }>({ viseme: 'X', syncMode: 'idle', fps: 60, jawOpen: -0.3 });

  const stateRef = useRef({ isSpeaking, isListening, isThinking, isPaused, expression, reducedMotion });
  useEffect(() => {
    stateRef.current = { isSpeaking, isListening, isThinking, isPaused, expression, reducedMotion };
  }, [isSpeaking, isListening, isThinking, isPaused, expression, reducedMotion]);

  const lidColorsRef = useRef({ left: '#caa088', right: '#caa088', mouthDark: '#2f1215' });

  // Respect user's prefers-reduced-motion setting
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const handler = (ev: MediaQueryListEvent) => setReducedMotion(ev.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  // Update viseme cues whenever spokenText changes
  useEffect(() => {
    engineRef.current.setSpeechText(spokenText);
    if (!isSpeaking) {
      engineRef.current.resetMouth();
    }
  }, [spokenText, isSpeaking]);

  // Preload portrait onto offscreen canvas for fast tear-free warping
  useEffect(() => {
    let active = true;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (!active) return;
      const off = document.createElement('canvas');
      off.width = img.naturalWidth || 1600;
      off.height = img.naturalHeight || 900;
      const octx = off.getContext('2d', { willReadFrequently: true });
      if (octx) {
        octx.drawImage(img, 0, 0, off.width, off.height);
        lidColorsRef.current = {
          left: sampleAvgHex(
            octx,
            MIRA_LANDMARKS.leftEye.cx * off.width - 8,
            MIRA_LANDMARKS.leftEye.lidSampleY * off.height,
            16,
            6,
            '#caa088'
          ),
          right: sampleAvgHex(
            octx,
            MIRA_LANDMARKS.rightEye.cx * off.width - 8,
            MIRA_LANDMARKS.rightEye.lidSampleY * off.height,
            16,
            6,
            '#caa088'
          ),
          mouthDark: '#2b1013',
        };
      }
      offscreenRef.current = off;
      setImgReady(true);
      setImgFailed(false);
    };
    img.onerror = () => {
      if (!active) return;
      setImgFailed(true);
    };
    img.src = avatarSrc;
    return () => {
      active = false;
    };
  }, [avatarSrc]);

  // Primary requestAnimationFrame render loop (30-60 FPS synchronized to audio playback clock)
  useEffect(() => {
    if (!imgReady || videoUrl) return;
    const canvas = canvasRef.current;
    const offscreen = offscreenRef.current;
    if (!canvas || !offscreen) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTelemetryPushMs = 0;

    const renderFrame = (now: number) => {
      const s = stateRef.current;
      const pose = engineRef.current.step(
        {
          nowPerfMs: now,
          isSpeaking: s.isSpeaking,
          isListening: s.isListening,
          isThinking: s.isThinking,
          isPaused: s.isPaused,
          expression: s.expression,
          reducedMotion: s.reducedMotion,
        },
        sharedAudioSynchronizer
      );

      const W = canvas.width;
      const H = canvas.height;
      const SW = offscreen.width;
      const SH = offscreen.height;

      ctx.clearRect(0, 0, W, H);

      // Cover scaling while keeping Mira centered and never cropping forehead/face
      const overscan = 1.018 * pose.breathScale;
      const scale = Math.max(W / SW, H / SH) * overscan;
      const drawW = SW * scale;
      const drawH = SH * scale;
      const originX = (W - drawW) / 2 + pose.headX;
      const originY = (H - drawH) * 0.1 + pose.headY;

      ctx.save();
      // Pivot subtle head rotation gently around neck center
      const pivotX = originX + drawW * 0.5;
      const pivotY = originY + drawH * 0.65;
      ctx.translate(pivotX, pivotY);
      ctx.rotate((pose.headTiltDeg * Math.PI) / 180);
      ctx.translate(-pivotX, -pivotY);

      // 1. Base photorealistic portrait frame
      ctx.drawImage(offscreen, 0, 0, SW, SH, originX, originY, drawW, drawH);

      // 2. Texture-mapped jaw / lower-lip mesh deformation
      const cxD = originX + MIRA_LANDMARKS.mouthCenterX * drawW;
      const leftCornerD = originX + MIRA_LANDMARKS.mouthLeftX * drawW;
      const rightCornerD = originX + MIRA_LANDMARKS.mouthRightX * drawW;
      const mouthW = rightCornerD - leftCornerD;
      const padX = mouthW * 0.28;
      const regionStartX = leftCornerD - padX;
      const regionEndX = rightCornerD + padX;
      const regionW = regionEndX - regionStartX;

      const upperEdgeY = originY + MIRA_LANDMARKS.upperLipEdgeY * drawH;
      const restLowerY = originY + MIRA_LANDMARKS.lowerLipTopY * drawH;
      const chinEndY = originY + MIRA_LANDMARKS.chinEndY * drawH;

      // Pixel jaw travel calibrated smoothly to mouth scale
      const maxDropPx = mouthW * 0.19;
      const centerDy = pose.target.jawOpen * maxDropPx;
      const currentLowerTopY = restLowerY + centerDy;
      const aperturePx = currentLowerTopY - upperEdgeY;

      // Draw feathered oral interior ONLY when lips actually open noticeably
      if (aperturePx > 2.2) {
        ctx.save();
        ctx.beginPath();
        const stretchHalfW = mouthW * 0.5 * (1 + pose.target.lipWidth * 0.22);
        const cornerY = (upperEdgeY + restLowerY) * 0.495;
        ctx.moveTo(cxD - stretchHalfW, cornerY);
        ctx.quadraticCurveTo(cxD, upperEdgeY - 1.5, cxD + stretchHalfW, cornerY);
        ctx.quadraticCurveTo(
          cxD,
          Math.max(upperEdgeY + 2, currentLowerTopY + 1.5),
          cxD - stretchHalfW,
          cornerY
        );
        ctx.closePath();

        const grad = ctx.createLinearGradient(0, upperEdgeY, 0, currentLowerTopY);
        grad.addColorStop(0, '#260d10');
        grad.addColorStop(0.55, '#3b151a');
        grad.addColorStop(1, '#2a0e12');
        ctx.fillStyle = grad;
        ctx.fill();

        // Subtle natural upper teeth edge inside upper curve when visible
        if (pose.target.upperTeeth > 0.15 && aperturePx > 4) {
          ctx.clip();
          ctx.fillStyle = `rgba(236, 230, 224, ${Math.min(0.62, pose.target.upperTeeth * 0.65)})`;
          ctx.beginPath();
          ctx.ellipse(
            cxD,
            upperEdgeY + 2.2,
            stretchHalfW * 0.68,
            Math.min(aperturePx * 0.32, mouthW * 0.055),
            0,
            0,
            Math.PI * 2
          );
          ctx.fill();
        }
        ctx.restore();
      }

      // Draw lower-lip + chin texture-warped mesh in smooth vertical columns
      if (Math.abs(centerDy) > 0.35 || Math.abs(pose.target.lipWidth) > 0.02) {
        const columns = 26;
        const srcStartX = (MIRA_LANDMARKS.mouthLeftX - (MIRA_LANDMARKS.mouthRightX - MIRA_LANDMARKS.mouthLeftX) * 0.28) * SW;
        const srcWTotal = (MIRA_LANDMARKS.mouthRightX - MIRA_LANDMARKS.mouthLeftX) * 1.56 * SW;
        const srcTopY = (MIRA_LANDMARKS.lowerLipTopY - 0.005) * SH;
        const srcH = (MIRA_LANDMARKS.chinEndY - MIRA_LANDMARKS.lowerLipTopY + 0.01) * SH;

        const colSrcW = srcWTotal / columns;
        const colDstBaseW = regionW / columns;
        const dstTopBaseY = restLowerY - 0.005 * drawH;
        const dstTotalH = chinEndY - restLowerY + 0.01 * drawH;

        for (let c = 0; c < columns; c++) {
          const u = (c + 0.5) / columns; // 0..1 across mouth region
          const centered = (u - 0.5) * 2; // -1..+1
          // Smooth raised-cosine weight falls gently to 0 at cheeks so zero vertical seams appear
          const weight = 0.5 * (1 + Math.cos(Math.PI * Math.min(1, Math.abs(centered))));
          const colDy = centerDy * weight;

          // Subtle horizontal pinch for O/OO or widen for E/EE
          const cornerPull = centered * pose.target.lipWidth * mouthW * 0.06 * weight;
          const sx = srcStartX + c * colSrcW;
          const dx = regionStartX + c * colDstBaseW + cornerPull;
          const dy = dstTopBaseY + colDy;
          // Stretch bottom back neatly into chinEndY without leaving a chin gap
          const dh = Math.max(8, dstTotalH - colDy * 0.65);

          ctx.save();
          ctx.globalAlpha = 0.85 * Math.min(1, weight * 1.45);
          ctx.drawImage(
            offscreen,
            sx,
            srcTopY,
            colSrcW + 0.8,
            srcH,
            dx,
            dy,
            colDstBaseW + 1.2,
            dh
          );
          ctx.restore();
        }
      }

      // 3. Natural Skin-Toned Eyelid Blinks
      if (pose.blink > 0.02) {
        const drawEyeBlink = (eye: typeof MIRA_LANDMARKS.leftEye, lidHex: string) => {
          const ex = originX + eye.cx * drawW;
          const ey = originY + eye.cy * drawH;
          const erx = eye.rx * drawW;
          const ery = eye.ry * drawH;

          ctx.save();
          ctx.beginPath();
          ctx.ellipse(ex, ey, erx * 1.08, ery * 1.15, 0, 0, Math.PI * 2);
          ctx.clip();

          const lidBottomY = ey - ery * 1.1 + pose.blink * (ery * 2.25);
          ctx.fillStyle = lidHex;
          ctx.beginPath();
          ctx.rect(ex - erx * 1.2, ey - ery * 1.3, erx * 2.4, Math.max(0, lidBottomY - (ey - ery * 1.3)));
          ctx.fill();

          // Subtle natural lash crease line along closing edge
          if (pose.blink > 0.25) {
            ctx.strokeStyle = 'rgba(42, 26, 24, 0.55)';
            ctx.lineWidth = Math.max(1.5, drawW * 0.0018);
            ctx.beginPath();
            ctx.moveTo(ex - erx, lidBottomY);
            ctx.quadraticCurveTo(ex, lidBottomY + ery * 0.28, ex + erx, lidBottomY);
            ctx.stroke();
          }
          ctx.restore();
        };

        drawEyeBlink(MIRA_LANDMARKS.leftEye, lidColorsRef.current.left);
        drawEyeBlink(MIRA_LANDMARKS.rightEye, lidColorsRef.current.right);
      }

      ctx.restore();

      if (now - lastTelemetryPushMs > 120) {
        lastTelemetryPushMs = now;
        setDiag({
          viseme: pose.viseme,
          syncMode: pose.syncMode,
          fps: pose.fps,
          jawOpen: Number(pose.target.jawOpen.toFixed(2)),
        });
        onTelemetry?.({
          viseme: pose.viseme,
          syncMode: pose.syncMode,
          fps: pose.fps,
          lastDriftMs: pose.lastDriftMs,
        });
      }

      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
  }, [imgReady, videoUrl, onTelemetry]);

  if (videoUrl) {
    return (
      <video
        key={videoUrl}
        src={videoUrl}
        autoPlay
        playsInline
        onEnded={onVideoEnded}
        className="w-full h-full object-cover object-top"
      />
    );
  }

  if (imgFailed) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-slate-800 to-slate-900 text-slate-300">
        <div className="w-24 h-24 rounded-full bg-blue-600/20 border border-blue-400/40 flex items-center justify-center text-2xl font-bold text-blue-300 mb-3">
          M
        </div>
        <p className="text-sm font-medium">{interviewerName}</p>
        <p className="text-xs text-slate-400 mt-1">AI Interviewer Portrait Fallback</p>
      </div>
    );
  }

  return (
    <div
      className="relative w-full h-full overflow-hidden bg-slate-950"
      data-active-viseme={diag.viseme}
      data-sync-mode={diag.syncMode}
      data-fps={diag.fps}
      data-jaw-open={diag.jawOpen}
    >
      {/* Crisp HTML img renders immediately while offscreen canvas preloads */}
      {!imgReady && (
        <img
          src={avatarSrc}
          alt={interviewerName}
          className="w-full h-full object-cover object-top"
        />
      )}
      <canvas
        ref={canvasRef}
        width={1280}
        height={720}
        aria-label={`${interviewerName} — Realistic AI Interviewer Video Stage`}
        className={`w-full h-full object-cover object-top block ${imgReady ? 'opacity-100' : 'opacity-0'}`}
      />
    </div>
  );
}
