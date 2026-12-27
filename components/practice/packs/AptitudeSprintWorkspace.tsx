'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  BookMarked,
  Clock,
  Flame,
  History,
  Play,
  RotateCcw,
  Send,
  TrendingUp,
  Zap,
} from 'lucide-react';
import { PackResourcesTab } from '@/components/practice/PackResourcesTab';
import type { AptitudeSprintTopic } from '@/lib/practice/packs/aptitudeSprintBank';
import type { PackAttemptAnswer, PackAttemptRecord } from '@/lib/practice/packs/packEngineServer';
import type { PracticeResourceItem } from '@/lib/practice/resourcesCatalog';

interface SprintQuestionItem {
  id: string;
  sprintSet: number;
  topic: AptitudeSprintTopic;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  prompt: string;
  options: Array<{ label: string; text: string }>;
}

interface Props {
  initialTab?: string;
  topics: readonly AptitudeSprintTopic[];
  activeAttempt: PackAttemptRecord | null;
  completedAttempts: PackAttemptRecord[];
  resources: PracticeResourceItem[];
  howToUse: string;
  sprintAnalytics?: {
    streakDays?: number;
    totalSprintsCompleted?: number;
    topicBreakdown?: Array<{ topic: string; avgSecs: number; accuracyPct: number; attempts: number }>;
  };
}

export function AptitudeSprintWorkspace({
  initialTab = 'sprint',
  topics,
  activeAttempt,
  completedAttempts: initialHistory,
  resources,
  howToUse,
  sprintAnalytics,
}: Props) {
  const [tab, setTab] = useState<'sprint' | 'analytics' | 'history' | 'resources'>(
    initialTab === 'history' ? 'history' : initialTab === 'resources' ? 'resources' : 'sprint'
  );
  const [sprintLength, setSprintLength] = useState<10 | 20>(20);
  const [topicFilter, setTopicFilter] = useState<string>('all');
  const [sprintNum, setSprintNum] = useState<number>(1);
  const [history, setHistory] = useState<PackAttemptRecord[]>(initialHistory);

  // Live Sprint State
  const [stage, setStage] = useState<'setup' | 'running' | 'result'>('setup');
  const [attemptId, setAttemptId] = useState<string | null>(activeAttempt?.id || null);
  const [questions, setQuestions] = useState<SprintQuestionItem[]>([]);
  const [curIdx, setCurIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, PackAttemptAnswer>>({});
  const [adaptiveLevel, setAdaptiveLevel] = useState<'Easy' | 'Medium' | 'Hard'>('Medium');
  const [serverDeadline, setServerDeadline] = useState<string | null>(null);
  const [remSecs, setRemSecs] = useState(0);
  const [evaluation, setEvaluation] = useState<{
    attempt: PackAttemptRecord;
    reviewItems: Array<{
      id: string;
      topic: string;
      isCorrect: boolean;
      prompt: string;
      userAnswer: string | null;
      correctOption: string | null;
      timeSpentSecs: number;
      workedSolution: string;
    }>;
  } | null>(null);
  const [loading, setLoading] = useState(false);

  const answersRef = useRef(answers);
  answersRef.current = answers;

  const startSprint = async (forceNew = true) => {
    setLoading(true);
    try {
      const res = await fetch('/api/practice/packs/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          packSlug: 'aptitude-sprint',
          setLabel: String(sprintNum),
          topicFilter,
          questionCount: sprintLength,
          forceNew,
        }),
      });
      const data = await res.json();
      if (data.expiredAutoSubmitted && data.evaluation) {
        setEvaluation(data.evaluation);
        setStage('result');
        return;
      }
      if (data.session) {
        setAttemptId(data.session.attemptId);
        setQuestions(data.session.questions);
        setCurIdx(0);
        setAnswers(data.session.answers || {});
        setServerDeadline(data.session.serverDeadline);
        setRemSecs(data.session.remainingSeconds);
        setAdaptiveLevel('Medium');
        setStage('running');
      }
    } finally {
      setLoading(false);
    }
  };

  const submitSprint = async (isAutoSubmit = false) => {
    if (!attemptId) return;
    setLoading(true);
    try {
      await fetch('/api/practice/packs/autosave', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ attemptId, answers: answersRef.current }),
      }).catch(() => {});
      const res = await fetch('/api/practice/packs/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ attemptId, isAutoSubmit }),
      });
      const data = await res.json();
      if (data.evaluation) {
        setEvaluation(data.evaluation);
        setHistory((prev) => [data.evaluation.attempt, ...prev]);
        setAttemptId(null);
        setStage('result');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (stage !== 'running' || !serverDeadline) return;
    const id = setInterval(() => {
      const s = Math.max(0, Math.floor((new Date(serverDeadline).getTime() - Date.now()) / 1000));
      setRemSecs(s);
      if (s === 0) submitSprint(true);
    }, 1000);
    return () => clearInterval(id);
  }, [stage, serverDeadline]); // eslint-disable-line react-hooks/exhaustive-deps

  // Track time spent on current sprint question & adapt UI target after 3 answered pace checkpoints
  const curQ = questions[curIdx] || null;
  useEffect(() => {
    if (stage !== 'running' || !curQ) return;
    const id = setInterval(() => {
      setAnswers((prev) => ({
        ...prev,
        [curQ.id]: {
          ...(prev[curQ.id] || { questionId: curQ.id }),
          timeSpentSecs: (prev[curQ.id]?.timeSpentSecs || 0) + 1,
        },
      }));
    }, 1000);
    return () => clearInterval(id);
  }, [stage, curQ?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Adaptive difficulty stepper: track answered sequence -> adjust next question difficulty preference (3 fast/confident -> Hard; 3 slow/skipped -> Easy)
  const pickOptionAndAdvance = (q: SprintQuestionItem, label: string) => {
    const timeSpent = answers[q.id]?.timeSpentSecs || 1;
    const updated = {
      ...answers,
      [q.id]: { ...(answers[q.id] || { questionId: q.id }), selectedOption: label, timeSpentSecs: timeSpent },
    };
    setAnswers(updated);

    const answeredCount = Object.values(updated).filter((a) => Boolean(a.selectedOption)).length;
    if (answeredCount >= 3) {
      const fastCount = Object.values(updated)
        .slice(-3)
        .filter((a) => (a.timeSpentSecs || 0) <= 45).length;
      if (fastCount === 3 && adaptiveLevel !== 'Hard') {
        setAdaptiveLevel(adaptiveLevel === 'Easy' ? 'Medium' : 'Hard');
      } else if (fastCount === 0 && adaptiveLevel !== 'Easy') {
        setAdaptiveLevel(adaptiveLevel === 'Hard' ? 'Medium' : 'Easy');
      }
    }

    if (curIdx + 1 < questions.length) {
      // Pick next unanswered matching adapted difficulty if available
      const remaining = questions.slice(curIdx + 1);
      const preferredIdx = remaining.findIndex((item) => item.difficulty === adaptiveLevel);
      setCurIdx(curIdx + 1 + (preferredIdx >= 0 ? preferredIdx : 0));
    }
  };

  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 pb-20 space-y-6 animate-fade-in-up">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <Link href="/practice" className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-400 hover:text-blue-600 mb-3">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Practice Hub
          </Link>
          <span className="block text-[10px] font-black uppercase tracking-widest text-teal-600 mb-1">
            Practice Pack C3
          </span>
          <h1 className="text-3xl font-black text-slate-900 tracking-tight">
            Quantitative &amp; Analytical Aptitude Sprint
          </h1>
          <p className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-3">
            <span>20-in-20 or 10-in-10 adaptive sprints across 19 placement topics with worked solutions &amp; shortcut tips.</span>
            <span className="inline-flex items-center gap-1 font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
              <Flame className="h-3 w-3" /> Streak: {sprintAnalytics?.streakDays || 0} days
            </span>
          </p>
        </div>

        <div className="flex gap-2">
          {([
            { id: 'sprint' as const, label: 'Sprint Arena', icon: Zap },
            { id: 'analytics' as const, label: 'Speed vs Accuracy', icon: TrendingUp },
            { id: 'history' as const, label: `History (${history.length})`, icon: History },
            { id: 'resources' as const, label: `Resources (${resources.length})`, icon: BookMarked },
          ]).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 border ${
                  tab === t.id ? 'bg-teal-600 text-white border-teal-600' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {tab === 'resources' && (
        <PackResourcesTab title="Aptitude & Reasoning Resources" howToUse={howToUse} resources={resources} />
      )}

      {tab === 'history' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-3">
          <h2 className="text-base font-extrabold text-slate-900">Completed Aptitude Sprints</h2>
          {history.length === 0 ? (
            <p className="text-sm text-slate-500">No sprints completed yet. Run your first 10/10 or 20/20 sprint!</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {history.map((att) => (
                <div key={att.id} className="py-3 flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-900">
                    Sprint Set #{att.setLabel} • {att.submittedAt ? new Date(att.submittedAt).toLocaleString() : ''}
                  </span>
                  <span className="font-black text-teal-700">
                    {att.score}/{att.totalMarks} ({att.percentage}%)
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'analytics' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
          <h2 className="text-base font-extrabold text-slate-900">Speed vs Accuracy &amp; Slowest Topics</h2>
          {sprintAnalytics?.topicBreakdown && sprintAnalytics.topicBreakdown.length > 0 ? (
            <div className="space-y-3">
              {sprintAnalytics.topicBreakdown.map((row) => (
                <div key={row.topic} className="rounded-xl border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-4 text-xs">
                  <span className="font-bold text-slate-900 w-48">{row.topic}</span>
                  <div className="flex-1 min-w-[160px] h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div className="h-full bg-teal-600 rounded-full" style={{ width: `${row.accuracyPct}%` }} />
                  </div>
                  <span className="font-bold text-slate-700">
                    {row.accuracyPct}% accuracy • avg {row.avgSecs}s/Q ({row.attempts} Qs)
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-500">Complete a sprint to measure speed per question vs accuracy by topic.</p>
          )}
        </div>
      )}

      {tab === 'sprint' && stage === 'setup' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-extrabold uppercase text-slate-500 mb-1.5">Sprint Mode</label>
              <div className="flex gap-2">
                <button
                  onClick={() => setSprintLength(20)}
                  className={`flex-1 py-2.5 rounded-xl text-xs font-bold border ${
                    sprintLength === 20 ? 'bg-teal-600 text-white border-teal-600' : 'bg-slate-50 border-slate-200 text-slate-700'
                  }`}
                >
                  20 Q / 20 Min
                </button>
                <button
                  onClick={() => setSprintLength(10)}
                  className={`flex-1 py-2.5 rounded-xl text-xs font-bold border ${
                    sprintLength === 10 ? 'bg-teal-600 text-white border-teal-600' : 'bg-slate-50 border-slate-200 text-slate-700'
                  }`}
                >
                  Quick 10 Q / 10 Min
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-extrabold uppercase text-slate-500 mb-1.5">Topic Filter (19 Topics)</label>
              <select
                value={topicFilter}
                onChange={(e) => setTopicFilter(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-xs font-bold text-slate-700"
              >
                <option value="all">All 19 Topics Mixed</option>
                {topics.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-extrabold uppercase text-slate-500 mb-1.5">Sprint Set (1–10)</label>
              <select
                value={sprintNum}
                onChange={(e) => setSprintNum(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-xs font-bold text-slate-700"
              >
                {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>Sprint Set #{n}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            {activeAttempt && (
              <button
                onClick={() => startSprint(false)}
                disabled={loading}
                className="px-5 py-2.5 rounded-xl bg-amber-500 text-white text-xs font-black inline-flex items-center gap-2"
              >
                <Play className="h-4 w-4 fill-white" /> Resume Active Sprint
              </button>
            )}
            <button
              onClick={() => startSprint(true)}
              disabled={loading}
              className="px-6 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-black inline-flex items-center gap-2"
            >
              <Zap className="h-4 w-4" /> {loading ? 'Launching...' : `Launch ${sprintLength}-Question Sprint`}
            </button>
          </div>
        </div>
      )}

      {tab === 'sprint' && stage === 'running' && curQ && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2 text-xs">
              <span className="font-black text-teal-700">
                Question {curIdx + 1} / {questions.length}
              </span>
              <span className="px-2 py-0.5 rounded bg-slate-100 font-bold text-slate-700">{curQ.topic}</span>
              <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-bold">
                Adaptive Bar: {adaptiveLevel}
              </span>
            </div>
            <div className="flex items-center gap-3">
              <span className="px-3 py-1.5 rounded-lg bg-slate-900 text-amber-300 font-mono text-xs font-bold inline-flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5" />
                {Math.floor(remSecs / 60)}:{(remSecs % 60).toString().padStart(2, '0')}
              </span>
              <button
                onClick={() => submitSprint(false)}
                disabled={loading}
                className="px-4 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-black inline-flex items-center gap-1"
              >
                <Send className="h-3.5 w-3.5" /> Finish Sprint
              </button>
            </div>
          </div>

          <p className="text-base font-extrabold text-slate-900">{curQ.prompt}</p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {curQ.options.map((opt) => {
              const sel = answers[curQ.id]?.selectedOption === opt.label;
              return (
                <button
                  key={opt.label}
                  onClick={() => pickOptionAndAdvance(curQ, opt.label)}
                  className={`text-left rounded-xl border p-4 text-sm flex items-center gap-3 transition-all ${
                    sel ? 'border-teal-600 bg-teal-50 font-bold text-teal-900' : 'border-slate-200 hover:border-teal-400'
                  }`}
                >
                  <span className="h-7 w-7 rounded-lg bg-slate-100 font-black text-xs flex items-center justify-center">
                    {opt.label}
                  </span>
                  <span>{opt.text}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'sprint' && stage === 'result' && evaluation && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm flex flex-wrap items-center justify-between gap-4">
            <div>
              <span className="text-xs font-black uppercase text-teal-700">{evaluation.attempt.readinessEstimate}</span>
              <h2 className="text-2xl font-black text-slate-900">
                Sprint Score: {evaluation.attempt.score}/{evaluation.attempt.totalMarks} ({evaluation.attempt.percentage}%)
              </h2>
            </div>
            <button
              onClick={() => {
                setSprintNum((n) => (n % 10) + 1);
                setStage('setup');
              }}
              className="px-4 py-2 rounded-xl bg-teal-600 text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Next Sprint Set
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-3">
            <h3 className="text-sm font-extrabold text-slate-900">Worked Step-by-Step Solutions &amp; Shortcut Tips</h3>
            <div className="space-y-3 max-h-[500px] overflow-y-auto pr-2">
              {evaluation.reviewItems.map((item, idx) => (
                <div
                  key={item.id}
                  className={`rounded-xl border p-4 text-xs space-y-1.5 ${
                    item.isCorrect ? 'border-emerald-200 bg-emerald-50/30' : 'border-rose-200 bg-rose-50/30'
                  }`}
                >
                  <div className="font-bold flex justify-between">
                    <span>Q{idx + 1} ({item.topic}) — {item.isCorrect ? 'Correct' : 'Incorrect'}</span>
                    <span>Your: {item.userAnswer || '—'} | Key: {item.correctOption} ({item.timeSpentSecs}s)</span>
                  </div>
                  <p className="text-slate-800">{item.prompt}</p>
                  <p className="text-slate-600 bg-white border border-slate-200 rounded-lg p-2.5 whitespace-pre-wrap">
                    {item.workedSolution}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
