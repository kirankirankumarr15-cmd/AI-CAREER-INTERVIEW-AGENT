'use client';

import Link from 'next/link';
import { AlertCircle, ArrowLeft, RefreshCw } from 'lucide-react';

export default function CategoryPracticeError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="max-w-xl mx-auto my-12 bg-white border border-rose-200 rounded-2xl p-8 text-center shadow-sm">
      <div className="h-12 w-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto mb-4">
        <AlertCircle className="h-6 w-6" />
      </div>
      <h2 className="text-lg font-extrabold text-slate-900 mb-2">Unable to load Practice Arena</h2>
      <p className="text-sm text-slate-600 mb-6">
        {error?.message || 'An unexpected error occurred while loading this practice category.'}
      </p>
      <div className="flex items-center justify-center gap-3">
        <button
          onClick={reset}
          className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-2"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Retry
        </button>
        <Link
          href="/practice"
          className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold inline-flex items-center gap-2"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Practice Hub
        </Link>
      </div>
    </div>
  );
}
