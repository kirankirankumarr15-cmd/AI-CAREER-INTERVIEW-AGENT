'use client';

import Link from 'next/link';
import { AlertTriangle, RotateCcw, ArrowLeft } from 'lucide-react';

export default function ApplyPrepareError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="max-w-xl mx-auto my-12 bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900 rounded-2xl p-6 text-center space-y-4 shadow-sm">
      <AlertTriangle className="h-8 w-8 text-rose-500 mx-auto" />
      <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
        Could not load Application Preparation
      </h2>
      <p className="text-xs text-slate-500 dark:text-slate-400">
        {process.env.NODE_ENV === 'development'
          ? error.message
          : 'An unexpected error occurred while loading this job.'}
      </p>
      <div className="flex items-center justify-center gap-3">
        <Link
          href="/applications"
          className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold inline-flex items-center gap-1.5"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to jobs
        </Link>
        <button
          type="button"
          onClick={() => reset()}
          className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
        >
          <RotateCcw className="h-3.5 w-3.5" /> Retry
        </button>
      </div>
    </div>
  );
}
