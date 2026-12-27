'use client';

import { useState, useMemo } from 'react';
import Link from 'next/link';
import { usePracticeStore } from '@/store/usePracticeStore';
import type { Question } from '@/lib/practice/questions';
import type {
  ArenaQuestionSubmission,
  CategoryWeightedStats,
} from '@/lib/practice/scoring';
import type { StudyPlanRecord, VerifiedResource } from '@/lib/practice/oopResourcesAndPlan';
import { PackResourcesTab } from '@/components/practice/PackResourcesTab';
import {
  CheckCircle2,
  Circle,
  BookOpen,
  BookMarked,
  Clock,
  Activity,
  Award,
  ArrowLeft,
  ExternalLink,
  Sparkles,
  Play,
  Info,
  AlertTriangle,
} from 'lucide-react';

interface ArenaLayoutProps {
  categoryId: string;
  categoryTitle: string;
  description: string;
  colorTheme: string;
  questions: Question[];
  initialStats: CategoryWeightedStats;
  initialSubmissions?: ArenaQuestionSubmission[];
  initialStudyPlan?: StudyPlanRecord | null;
  initialCompletedDays?: number[];
  initialRecommendedDays?: number[];
  initialResources?: VerifiedResource[];
  initialHowToUse?: string;
  children: React.ReactNode;
}

export function ArenaLayout({
  categoryId,
  categoryTitle,
  description,
  colorTheme,
  questions,
  initialStats,
  initialSubmissions = [],
  initialStudyPlan = null,
  initialCompletedDays = [],
  initialRecommendedDays = [],
  initialResources = [],
  initialHowToUse = 'Study one subtopic resource first, then solve 3–5 matching problems in this category.',
  children,
}: ArenaLayoutProps) {
  const { subjectStats } = usePracticeStore();
  const [activeTab, setActiveTab] = useState<'overview' | 'problems' | 'study-plan' | 'submissions' | 'resources'>('problems');
  const [completedDays, setCompletedDays] = useState<number[]>(initialCompletedDays);
  const [recommendedDays, setRecommendedDays] = useState<number[]>(initialRecommendedDays);
  const [savingDay, setSavingDay] = useState<number | null>(null);
  const [planError, setPlanError] = useState<string | null>(null);
  const [submissions] = useState<ArenaQuestionSubmission[]>(initialSubmissions);

  const clientStat = subjectStats[categoryId];
  const stats = useMemo(() => {
    const solved = Math.max(initialStats.solvedCount, clientStat?.solved ?? 0);
    const total = questions.length || initialStats.totalCount;
    const accuracy = initialStats.attemptedCount > 0 ? initialStats.recentAccuracyPct : (clientStat?.accuracy ?? 0);
    const skillScore = initialStats.skillScore;
    return { solved, total, accuracy, skillScore };
  }, [initialStats, clientStat, questions.length]);

  const questionMap = useMemo(() => {
    return new Map(questions.map((q) => [q.id, q]));
  }, [questions]);

  const resourceMap = useMemo(() => {
    return new Map(initialResources.map((r) => [r.id, r]));
  }, [initialResources]);

  const starterQuestion = useMemo(() => {
    const solvedSet = new Set(submissions.filter((s) => s.status === 'solved').map((s) => s.questionId));
    return questions.find((q) => !solvedSet.has(q.id)) || questions[0] || null;
  }, [questions, submissions]);

  const toggleDayComplete = async (dayNumber: number) => {
    if (!initialStudyPlan) return;
    const nextCompleted = !completedDays.includes(dayNumber);
    const previous = completedDays;
    setPlanError(null);
    setSavingDay(dayNumber);
    setCompletedDays((prev) =>
      nextCompleted ? Array.from(new Set([...prev, dayNumber])).sort((a, b) => a - b) : prev.filter((d) => d !== dayNumber)
    );

    try {
      const res = await fetch('/api/practice/study-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: categoryId,
          planId: initialStudyPlan.id,
          dayNumber,
          completed: nextCompleted,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCompletedDays(previous);
        setPlanError(data?.error || 'Could not save study plan progress. Please sign in and retry.');
        return;
      }
      if (Array.isArray(data.completedDays)) {
        setCompletedDays(data.completedDays);
      }
      if (Array.isArray(data.recommendedDayNumbers)) {
        setRecommendedDays(data.recommendedDayNumbers);
      }
    } catch {
      setCompletedDays(previous);
      setPlanError('Network error saving study plan progress. Please retry.');
    } finally {
      setSavingDay(null);
    }
  };

  const getThemeClasses = () => {
    switch (colorTheme) {
      case 'indigo': return { bg: 'bg-blue-600', text: 'text-blue-600', lightBg: 'bg-blue-50', border: 'border-blue-200' };
      case 'violet': return { bg: 'bg-violet-600', text: 'text-violet-600', lightBg: 'bg-violet-50', border: 'border-violet-200' };
      case 'fuchsia': return { bg: 'bg-fuchsia-600', text: 'text-fuchsia-600', lightBg: 'bg-fuchsia-50', border: 'border-fuchsia-200' };
      case 'sky': return { bg: 'bg-sky-600', text: 'text-sky-600', lightBg: 'bg-sky-50', border: 'border-sky-200' };
      case 'cyan': return { bg: 'bg-cyan-600', text: 'text-cyan-600', lightBg: 'bg-cyan-50', border: 'border-cyan-200' };
      case 'orange': return { bg: 'bg-orange-600', text: 'text-orange-600', lightBg: 'bg-orange-50', border: 'border-orange-200' };
      case 'amber': return { bg: 'bg-amber-600', text: 'text-amber-600', lightBg: 'bg-amber-50', border: 'border-amber-200' };
      case 'rose': return { bg: 'bg-rose-600', text: 'text-rose-600', lightBg: 'bg-rose-50', border: 'border-rose-200' };
      default: return { bg: 'bg-blue-600', text: 'text-blue-600', lightBg: 'bg-blue-50', border: 'border-blue-200' };
    }
  };

  const theme = getThemeClasses();

  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 pb-20 animate-fade-in-up">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
        <div>
          <Link href="/practice" className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-400 hover:text-blue-600 transition-colors mb-5">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Practice Hub
          </Link>
          <div className="flex items-center gap-3 mb-2">
            <span className={`px-2.5 py-1 rounded-lg text-xs font-black uppercase tracking-widest ${theme.lightBg} ${theme.text} ${theme.border} border`}>
              Practice Arena
            </span>
            <span className="text-sm font-bold text-slate-400">CareerPilot</span>
          </div>
          <h1 className="text-3xl md:text-4xl font-black text-slate-900 tracking-tight">{categoryTitle}</h1>
          <p className="mt-2 text-slate-500 font-medium max-w-2xl text-sm md:text-base leading-relaxed">{description}</p>
        </div>

        <div className="flex items-center gap-4 shrink-0">
          <div
            title={initialStats.formulaDescription}
            className="bg-white border border-slate-200 rounded-2xl px-5 py-3 shadow-sm flex flex-col items-center cursor-help"
          >
            <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider flex items-center gap-1">
              Skill Score <Info className="h-3 w-3" />
            </span>
            <span className={`text-2xl font-black ${theme.text}`}>{stats.skillScore}/100</span>
          </div>
          <div className="bg-white border border-slate-200 rounded-2xl px-5 py-3 shadow-sm flex flex-col items-center">
            <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Solved</span>
            <span className="text-2xl font-black text-slate-900">
              {stats.solved}/{stats.total}
            </span>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-6 border-b border-slate-200 mb-8 overflow-x-auto custom-scrollbar">
        {([
          { id: 'overview' as const, label: 'Overview', icon: Activity },
          { id: 'problems' as const, label: `Problems (${questions.length})`, icon: BookOpen },
          { id: 'study-plan' as const, label: 'Study Plan', icon: Clock },
          { id: 'submissions' as const, label: `Submissions (${submissions.length})`, icon: CheckCircle2 },
          { id: 'resources' as const, label: `Resources (${initialResources.length})`, icon: BookMarked },
        ] as const).map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 pb-3 px-1 text-sm font-bold transition-all relative whitespace-nowrap ${
                isActive ? `${theme.text}` : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <Icon className={`h-4 w-4 ${isActive ? '' : 'opacity-70'}`} />
              {tab.label}
              {isActive && (
                <div className={`absolute bottom-0 left-0 right-0 h-0.5 rounded-t-full ${theme.bg}`} />
              )}
            </button>
          );
        })}
      </div>

      {/* Content */}
      <div className="min-h-[500px]">
        {activeTab === 'problems' && children}

        {activeTab === 'resources' && (
          <PackResourcesTab
            title={`${categoryTitle} Resources`}
            howToUse={initialHowToUse}
            resources={initialResources}
          />
        )}

        {activeTab === 'overview' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Readiness Analytics & Difficulty Split */}
            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5">
              <h3 className="font-bold text-slate-900 flex items-center gap-2">
                <Award className={`h-5 w-5 ${theme.text}`} />
                Readiness Analytics
              </h3>
              <div className="space-y-4">
                <div>
                  <div className="flex justify-between text-xs font-bold mb-1.5">
                    <span className="text-slate-500">Recent Accuracy</span>
                    <span className="text-slate-900">{stats.accuracy}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div className={`h-full rounded-full ${theme.bg}`} style={{ width: `${stats.accuracy}%` }} />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-xs font-bold mb-1.5">
                    <span className="text-slate-500">Problem Completion</span>
                    <span className="text-slate-900">{stats.solved} / {stats.total}</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${theme.bg} opacity-75`}
                      style={{ width: `${Math.min(100, (stats.solved / Math.max(1, stats.total)) * 100)}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Difficulty Breakdown</p>
                <div className="grid grid-cols-3 gap-2 text-center">
                  {(['Easy', 'Medium', 'Hard'] as const).map((diff) => {
                    const row = initialStats.difficultyBreakdown[diff];
                    return (
                      <div key={diff} className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                        <span className="text-[10px] font-bold text-slate-500 uppercase">{diff}</span>
                        <p className="text-sm font-black text-slate-900 mt-0.5">
                          {row.solved}/{row.total}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-600 leading-relaxed">
                <span className="font-bold text-slate-800 block mb-0.5">Weighted Skill Score Formula</span>
                {initialStats.formulaDescription}
              </div>
            </div>

            {/* Subtopics & Starter Question */}
            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5">
              <h3 className="font-bold text-slate-900 flex items-center gap-2">
                <BookOpen className={`h-5 w-5 ${theme.text}`} />
                Topics &amp; Subtopics ({questions.length} problems)
              </h3>
              <div className="space-y-3">
                {initialStats.subtopicBreakdown.map((item) => (
                  <div key={item.subtopic}>
                    <div className="flex justify-between text-xs font-bold mb-1">
                      <span className="text-slate-700">{item.subtopic}</span>
                      <span className="text-slate-500">{item.solved} / {item.total} solved</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${theme.bg}`}
                        style={{ width: `${Math.min(100, (item.solved / Math.max(1, item.total)) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              {starterQuestion && (
                <div className="pt-4 border-t border-slate-100">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                    Recommended Next Question
                  </p>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 truncate">{starterQuestion.title}</p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {starterQuestion.subtopic} • {starterQuestion.difficulty}
                      </p>
                    </div>
                    <Link
                      href={`/practice/solve/${starterQuestion.id}`}
                      className="shrink-0 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      Start <Play className="h-3 w-3 fill-white" />
                    </Link>
                  </div>
                </div>
              )}
            </div>

            {/* Verified Learning Resources */}
            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
              <h3 className="font-bold text-slate-900 flex items-center gap-2">
                <Sparkles className={`h-5 w-5 ${theme.text}`} />
                Verified Learning Resources
              </h3>
              {initialResources.length > 0 ? (
                <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1 custom-scrollbar">
                  {initialResources.map((resItem) => (
                    <a
                      key={resItem.id}
                      href={resItem.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block rounded-xl border border-slate-200 hover:border-blue-300 hover:bg-blue-50/40 p-3 transition-colors group"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs font-bold text-slate-800 group-hover:text-blue-700 leading-snug">
                          {resItem.title}
                        </span>
                        <ExternalLink className="h-3.5 w-3.5 text-slate-400 group-hover:text-blue-600 shrink-0 mt-0.5" />
                      </div>
                      <div className="flex items-center gap-2 mt-2">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          Free
                        </span>
                        <span className="text-[10px] font-semibold text-slate-500 uppercase">
                          {resItem.subtopic} • {resItem.type}
                        </span>
                      </div>
                    </a>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-slate-500">
                  Resources for each problem appear inside the problem workspace when available.
                </p>
              )}
            </div>
          </div>
        )}

        {activeTab === 'study-plan' && (
          <div className="space-y-6">
            {initialStudyPlan ? (
              <>
                <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-xl font-extrabold text-slate-900">{initialStudyPlan.title}</h2>
                    <p className="text-sm text-slate-500 mt-1">{initialStudyPlan.description}</p>
                    {recommendedDays.length > 0 && (
                      <p className="text-xs font-semibold text-amber-700 mt-2 flex items-center gap-1.5">
                        <Sparkles className="h-3.5 w-3.5" />
                        Weak-area focus updated from your submissions: prioritize Day {recommendedDays.join(', Day ')}.
                      </p>
                    )}
                  </div>
                  <div className="shrink-0 bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-right">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Progress</span>
                    <p className="text-xl font-black text-slate-900">
                      {completedDays.length}/{initialStudyPlan.days.length} days
                    </p>
                  </div>
                </div>

                {planError && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700 flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>{planError}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {[...initialStudyPlan.days]
                    .sort((a, b) => {
                      const aRec = recommendedDays.includes(a.day) ? 1 : 0;
                      const bRec = recommendedDays.includes(b.day) ? 1 : 0;
                      if (aRec !== bRec) return bRec - aRec;
                      return a.day - b.day;
                    })
                    .map((day) => {
                      const isDone = completedDays.includes(day.day);
                      const isPriority = recommendedDays.includes(day.day);
                      return (
                        <div
                          key={day.day}
                          className={`rounded-2xl border p-5 transition-all ${
                            isDone
                              ? 'bg-emerald-50/40 border-emerald-200'
                              : isPriority
                                ? 'bg-amber-50/40 border-amber-300 shadow-sm'
                                : 'bg-white border-slate-200 shadow-sm'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-xs font-black uppercase tracking-wider text-slate-500">
                                  Day {day.day}
                                </span>
                                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-700">
                                  {day.focus}
                                </span>
                                {isPriority && !isDone && (
                                  <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                                    Priority Focus
                                  </span>
                                )}
                              </div>
                              <h3 className="text-base font-extrabold text-slate-900 mt-1">{day.title}</h3>
                              <p className="text-xs text-slate-600 mt-1">{day.goal}</p>
                            </div>
                            <button
                              onClick={() => toggleDayComplete(day.day)}
                              disabled={savingDay === day.day}
                              aria-label={`Mark Day ${day.day} complete`}
                              className="p-1.5 rounded-lg hover:bg-slate-100 transition-colors shrink-0"
                            >
                              {isDone ? (
                                <CheckCircle2 className="h-6 w-6 text-emerald-600 fill-emerald-50" />
                              ) : (
                                <Circle className="h-6 w-6 text-slate-300 hover:text-blue-500" />
                              )}
                            </button>
                          </div>

                          <div className="mt-4 pt-3 border-t border-slate-100 space-y-2">
                            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                              Practice Problems
                            </p>
                            <div className="flex flex-wrap gap-2">
                              {day.questionIds.map((qid) => {
                                const q = questionMap.get(qid);
                                if (!q) return null;
                                return (
                                  <Link
                                    key={qid}
                                    href={`/practice/solve/${q.id}`}
                                    className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-blue-50 hover:text-blue-700 text-slate-700 text-xs font-semibold transition-colors"
                                  >
                                    #{q.number.toString().padStart(2, '0')} {q.title}
                                  </Link>
                                );
                              })}
                            </div>
                            {day.resourceIds.length > 0 && (
                              <div className="flex flex-wrap gap-2 pt-1">
                                {day.resourceIds.map((rid) => {
                                  const r = resourceMap.get(rid);
                                  if (!r) return null;
                                  return (
                                    <a
                                      key={rid}
                                      href={r.url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:underline"
                                    >
                                      {r.title}
                                      <span className="px-1 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[9px]">Free</span>
                                      <ExternalLink className="h-3 w-3" />
                                    </a>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                </div>
              </>
            ) : (
              <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center text-slate-500">
                No study plan available for this category yet.
              </div>
            )}
          </div>
        )}

        {activeTab === 'submissions' && (
          <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
            {submissions.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                      <th className="py-3.5 px-5">Problem</th>
                      <th className="py-3.5 px-4">Subtopic</th>
                      <th className="py-3.5 px-4">Status</th>
                      <th className="py-3.5 px-4">Score</th>
                      <th className="py-3.5 px-4">Attempts</th>
                      <th className="py-3.5 px-4">Updated</th>
                      <th className="py-3.5 px-5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {submissions.map((sub) => (
                      <tr key={sub.questionId} className="hover:bg-slate-50/60">
                        <td className="py-3.5 px-5 font-bold text-slate-900">{sub.questionTitle}</td>
                        <td className="py-3.5 px-4 text-xs text-slate-600">{sub.subtopic}</td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                              sub.status === 'solved'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-amber-50 text-amber-700 border border-amber-200'
                            }`}
                          >
                            {sub.status === 'solved' ? 'Solved' : 'Attempted'}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 font-bold text-slate-900">{sub.score}%</td>
                        <td className="py-3.5 px-4 text-slate-600">{sub.attempts}</td>
                        <td className="py-3.5 px-4 text-xs text-slate-500">
                          {new Date(sub.lastAttemptAt).toLocaleDateString()}
                        </td>
                        <td className="py-3.5 px-5 text-right">
                          <Link
                            href={`/practice/solve/${sub.questionId}`}
                            className="text-xs font-bold text-blue-600 hover:underline"
                          >
                            Open →
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="py-16 px-6 text-center">
                <CheckCircle2 className="h-10 w-10 text-slate-300 mx-auto mb-3" />
                <h3 className="text-base font-extrabold text-slate-900 mb-1">No submissions yet</h3>
                <p className="text-sm text-slate-500 mb-5">
                  Solve a problem in this category to see your attempt history, accuracy, and score impact.
                </p>
                <button
                  onClick={() => setActiveTab('problems')}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
                >
                  Browse Problems
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
