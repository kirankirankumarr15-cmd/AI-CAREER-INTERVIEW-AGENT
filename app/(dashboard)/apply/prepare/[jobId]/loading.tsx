export default function ApplyPrepareLoading() {
  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-16">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-3">
        <p className="text-xs font-bold text-blue-600 animate-pulse">
          Loading Application Preparation Workspace...
        </p>
        <div className="h-6 bg-slate-200 dark:bg-slate-800 rounded w-1/2 animate-pulse" />
        <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-1/3 animate-pulse" />
      </div>
      <div className="grid md:grid-cols-2 gap-6">
        <div className="h-44 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse" />
        <div className="h-44 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse" />
      </div>
      <div className="h-56 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse" />
    </div>
  );
}
