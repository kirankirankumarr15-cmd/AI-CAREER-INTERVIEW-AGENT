import Link from 'next/link';
import { Briefcase, ArrowLeft } from 'lucide-react';

export default function PrepareKitNotFound() {
  return (
    <div className="max-w-xl mx-auto my-12 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center space-y-4 shadow-sm">
      <Briefcase className="h-8 w-8 text-slate-400 mx-auto" />
      <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
        Job Preparation Kit Not Found
      </h2>
      <p className="text-xs text-slate-500 dark:text-slate-400">
        This job snapshot may have expired or was not saved. Return to Apply for Jobs and click Prepare again.
      </p>
      <Link
        href="/applications"
        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Jobs
      </Link>
    </div>
  );
}
