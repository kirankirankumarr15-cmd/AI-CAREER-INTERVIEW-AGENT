export default function ApplicationsPrepareLoading() {
  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
        <p className="text-xs font-bold text-blue-600 animate-pulse">
          Loading Application Preparation Workspace...
        </p>
      </div>
      <div className="h-24 rounded-2xl bg-slate-200/70 dark:bg-slate-800 animate-pulse" />
      <div className="h-64 rounded-2xl bg-slate-200/70 dark:bg-slate-800 animate-pulse" />
    </div>
  );
}
