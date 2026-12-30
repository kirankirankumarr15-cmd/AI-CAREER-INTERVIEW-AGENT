'use client';

import React, { useRef, useState } from 'react';
import { Video, VideoOff, Minimize2, Maximize2, Move } from 'lucide-react';

interface CandidateCameraProps {
  cameraEnabled: boolean;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  onToggleCamera: () => void;
  candidateName?: string;
}

export function CandidateCamera({
  cameraEnabled,
  videoRef,
  onToggleCamera,
  candidateName = 'Candidate',
}: CandidateCameraProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: offset.x,
      origY: offset.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    // Clamp dragging within safe bounds so captions and top status badges remain unobstructed
    setOffset({
      x: Math.max(-240, Math.min(0, dragRef.current.origX + dx)),
      y: Math.max(-160, Math.min(0, dragRef.current.origY + dy)),
    });
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  if (collapsed) {
    return (
      <div className="flex items-center gap-1.5 rounded-xl bg-slate-950/85 backdrop-blur-md border border-slate-700/70 px-2.5 py-1.5 shadow-lg">
        <button
          type="button"
          onClick={onToggleCamera}
          className="text-[11px] font-semibold text-slate-200 hover:text-white inline-flex items-center gap-1"
          title={cameraEnabled ? 'Turn camera off' : 'Enable camera preview'}
        >
          {cameraEnabled ? <Video className="h-3.5 w-3.5 text-blue-400" /> : <VideoOff className="h-3.5 w-3.5 text-slate-400" />}
          <span>{cameraEnabled ? 'Cam On' : 'Cam Off'}</span>
        </button>
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          aria-label="Expand candidate camera"
          className="p-0.5 text-slate-400 hover:text-white"
        >
          <Maximize2 className="h-3 w-3" />
        </button>
      </div>
    );
  }

  return (
    <div
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      style={{ transform: `translate(${offset.x}px, ${offset.y}px)` }}
      className="relative w-24 sm:w-40 h-16 sm:h-24 rounded-xl overflow-hidden border border-slate-600/80 shadow-2xl bg-slate-950/90 cursor-grab active:cursor-grabbing select-none"
      data-testid="candidate-camera-pip"
    >
      {cameraEnabled ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="w-full h-full object-cover -scale-x-100"
        />
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center bg-slate-900/95 text-slate-400 p-2 text-center">
          <VideoOff className="h-4 w-4 text-slate-500 mb-1" />
          <span className="text-[10px] font-semibold text-slate-300 truncate max-w-full">
            {candidateName}
          </span>
          <button
            type="button"
            onClick={onToggleCamera}
            className="mt-1 px-2 py-0.5 rounded bg-blue-600/80 hover:bg-blue-500 text-white text-[9px] font-bold"
          >
            Enable Camera
          </button>
        </div>
      )}

      {/* Top controls bar */}
      <div className="absolute top-1 left-1 right-1 flex items-center justify-between pointer-events-auto">
        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-black/60 text-[9px] font-semibold text-slate-200">
          <Move className="h-2.5 w-2.5 opacity-70" /> You
        </span>
        <div className="flex items-center gap-1">
          {cameraEnabled && (
            <button
              type="button"
              onClick={onToggleCamera}
              aria-label="Turn off camera"
              className="p-1 rounded bg-black/60 hover:bg-rose-600 text-white transition-colors"
            >
              <VideoOff className="h-2.5 w-2.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            aria-label="Collapse candidate camera"
            className="p-1 rounded bg-black/60 hover:bg-slate-700 text-white transition-colors"
          >
            <Minimize2 className="h-2.5 w-2.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
