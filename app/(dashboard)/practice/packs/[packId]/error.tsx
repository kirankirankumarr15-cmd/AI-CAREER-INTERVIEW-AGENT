'use client';

import Link from 'next/link';
import { AlertTriangle, RefreshCw } from 'lucide-react';

export default function PracticePackError({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <div className="max-w-xl mx-auto my-12 bg-white border border-rose-200 rounded-2xl p-8 text-center shadow-sm">
      <AlertTriangle className="h-8 w-8 text-rose-600 mx-auto mb-3" />
      <h2 className="text-lg font-extrabold text-slate-900 mb-2">Unable to Load Practice Pack</h2>
      <p className="text-xs text-slate-600 mb-5">{error?.message || 'An unexpected error occurred.'}</p>
      <div className="flex justify-center gap-3">
        <button
          onClick={reset}
          className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold inline-flex items-center gap-1.5"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Retry
        </button>
        <Link href="/practice" className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold">
          Back to Practice Hub
        </Link>
      </div>
    </div>
  );
}
