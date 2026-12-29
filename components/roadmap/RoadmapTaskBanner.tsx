'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useSearchParams, usePathname } from 'next/navigation';
import { ArrowLeft, CheckCircle2, Route, Loader2 } from 'lucide-react';

interface ActiveTaskContext {
  roadmapTaskId: string;
  week: string;
  taskTitle: string;
  topic: string;
  returnTo: string;
  selfReportable: boolean;
}

const STORAGE_KEY = 'prism_active_roadmap_task';

export function RoadmapTaskBanner() {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const [ctx, setCtx] = useState<ActiveTaskContext | null>(null);
  const [completing, setCompleting] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const taskId = searchParams.get('roadmapTaskId');
    if (taskId) {
      const rawReturn = searchParams.get('returnTo') || '/roadmap';
      const safeReturn = rawReturn.startsWith('/') && !rawReturn.startsWith('//') ? rawReturn : '/roadmap';
      const selfReportable = pathname === '/profile' || pathname === '/learn';
      const next: ActiveTaskContext = {
        roadmapTaskId: taskId,
        week: searchParams.get('week') || '',
        taskTitle: searchParams.get('taskTitle') || 'Roadmap Activity',
        topic: searchParams.get('topic') || 'Practice',
        returnTo: safeReturn,
        selfReportable,
      };
      setCtx(next);
      setCompleted(false);
      setErrorMsg(null);
      try {
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {}
      return;
    }

    if (pathname === '/roadmap') {
      setCtx(null);
      try {
        sessionStorage.removeItem(STORAGE_KEY);
      } catch {}
      return;
    }

    try {
      const saved = sessionStorage.getItem(STORAGE_KEY);
      if (saved && pathname.startsWith('/practice/solve/')) {
        setCtx(JSON.parse(saved));
      } else if (!pathname.startsWith('/practice/solve/')) {
        setCtx(null);
      }
    } catch {
      setCtx(null);
    }
  }, [searchParams, pathname]);

  if (!ctx || pathname === '/roadmap') return null;

  const handleMarkDone = async () => {
    if (completing || completed) return;
    setCompleting(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/roadmap/task', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          taskId: ctx.roadmapTaskId,
          action: 'complete',
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Could not mark task complete');
      }
      setCompleted(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update roadmap task');
    } finally {
      setCompleting(false);
    }
  };

  return (
    <div className="mb-4 rounded-2xl border border-blue-200 bg-blue-50/90 dark:bg-blue-950/40 dark:border-blue-800 px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-sm">
      <div className="flex flex-wrap items-center gap-2.5 text-xs">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-600 text-white font-bold">
          <Route className="h-3.5 w-3.5" />
          {ctx.week ? `Week ${ctx.week}` : 'Roadmap'}
        </span>
        <span className="font-bold text-slate-900 dark:text-slate-100">
          Roadmap Task: {ctx.taskTitle}
        </span>
        <span className="text-slate-400">•</span>
        <span className="font-semibold text-blue-700 dark:text-blue-300">
          Topic: {ctx.topic}
        </span>
        {errorMsg && (
          <span className="text-rose-600 font-semibold ml-2">{errorMsg}</span>
        )}
      </div>

      <div className="flex items-center gap-2">
        {ctx.selfReportable ? (
          <button
            type="button"
            onClick={handleMarkDone}
            disabled={completing || completed}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
              completed
                ? 'bg-emerald-600 text-white'
                : 'bg-white border border-blue-200 text-blue-700 hover:bg-blue-100'
            } disabled:opacity-80`}
          >
            {completing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <CheckCircle2 className="h-3.5 w-3.5" />
            )}
            {completed ? 'Completed (Self-Reported)' : completing ? 'Saving...' : 'Mark as Done (Self-Reported)'}
          </button>
        ) : (
          <span className="px-2.5 py-1 rounded-lg bg-blue-100 text-blue-800 text-[11px] font-bold">
            In Progress • Verified upon submission
          </span>
        )}

        <Link
          href={ctx.returnTo}
          className="px-3 py-1.5 rounded-xl bg-slate-900 text-white hover:bg-slate-800 text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Roadmap
        </Link>
      </div>
    </div>
  );
}
