'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import {
  ArrowLeft,
  BookMarked,
  CheckCircle2,
  Clock,
  Cpu,
  History,
  Layers,
  Play,
  RotateCcw,
  Send,
  Sparkles,
} from 'lucide-react';
import { PackResourcesTab } from '@/components/practice/PackResourcesTab';
import type { CoreCsModuleMeta } from '@/lib/practice/packs/coreCsPackBank';
import { CORE_CS_QUESTIONS } from '@/lib/practice/packs/coreCsPackBank';
import type { PackAttemptRecord } from '@/lib/practice/packs/packEngineServer';
import type { PracticeResourceItem } from '@/lib/practice/resourcesCatalog';

const Editor = dynamic(() => import('@monaco-editor/react'), { ssr: false });

interface Props {
  initialTab?: string;
  initialAction?: string;
  modules: CoreCsModuleMeta[];
  activeAttempt: PackAttemptRecord | null;
  completedAttempts: PackAttemptRecord[];
  resources: PracticeResourceItem[];
  howToUse: string;
}

export function CoreCsPackWorkspace({
  initialTab = 'modules',
  modules,
  activeAttempt,
  completedAttempts: initialHistory,
  resources,
  howToUse,
}: Props) {
  const [tab, setTab] = useState<'diagnostic' | 'modules' | 'timed-40' | 'study-plan' | 'history' | 'resources'>(
    initialTab === 'history'
      ? 'history'
      : initialTab === 'resources'
        ? 'resources'
        : initialTab === 'diagnostic'
          ? 'diagnostic'
          : 'modules'
  );
  const [selectedMod, setSelectedMod] = useState<'dsa' | 'dbms' | 'os' | 'cn'>('dsa');
  const [subView, setSubView] = useState<'practice' | 'cheat-sheet' | 'flashcards'>('practice');
  const [flippedCard, setFlippedCard] = useState<number | null>(null);
  const [localAnswers, setLocalAnswers] = useState<Record<string, string>>({});
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [codeLang, setCodeLang] = useState<'c' | 'cpp' | 'java' | 'python'>('java');
  const [codeOutput, setCodeOutput] = useState<Record<string, string>>({});
  const [history, setHistory] = useState<PackAttemptRecord[]>(initialHistory);

  // Timed Diagnostic / 40-Q Exam State
  const [examStage, setExamStage] = useState<'idle' | 'running' | 'done'>('idle');
  const [examAttemptId, setExamAttemptId] = useState<string | null>(activeAttempt?.id || null);
  const [examQuestions, setExamQuestions] = useState<
    Array<{
      id: string;
      sectionId: string;
      subtopic: string;
      type: string;
      prompt: string;
      options?: Array<{ label: string; text: string }>;
    }>
  >([]);
  const [examAnswers, setExamAnswers] = useState<Record<string, { questionId: string; selectedOption?: string }>>({});
  const [serverDeadline, setServerDeadline] = useState<string | null>(null);
  const [remSecs, setRemSecs] = useState<number>(0);
  const [evaluation, setEvaluation] = useState<{ attempt: PackAttemptRecord; reviewItems: Array<{ id: string; topic: string; isCorrect: boolean; prompt: string; workedSolution: string }> } | null>(null);
  const [loading, setLoading] = useState(false);

  const activeModule = modules.find((m) => m.id === selectedMod) || modules[0];
  const modQuestions = CORE_CS_QUESTIONS.filter((q) => q.moduleId === selectedMod);

  const startTimedAssessment = async (mode: 'diagnostic' | 'core_cs_40', forceNew = true) => {
    setLoading(true);
    try {
      const res = await fetch('/api/practice/packs/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          packSlug: 'core-cs',
          blueprintSlug: 'core-cs-module-test',
          mode,
          forceNew,
        }),
      });
      const data = await res.json();
      if (data.expiredAutoSubmitted && data.evaluation) {
        setEvaluation(data.evaluation);
        setExamStage('done');
        return;
      }
      if (data.session) {
        setExamAttemptId(data.session.attemptId);
        setExamQuestions(data.session.questions);
        setExamAnswers(data.session.answers || {});
        setServerDeadline(data.session.serverDeadline);
        setRemSecs(data.session.remainingSeconds);
        setEvaluation(null);
        setExamStage('running');
      }
    } finally {
      setLoading(false);
    }
  };

  const submitTimedAssessment = async (isAutoSubmit = false) => {
    if (!examAttemptId) return;
    setLoading(true);
    try {
      await fetch('/api/practice/packs/autosave', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ attemptId: examAttemptId, answers: examAnswers }),
      }).catch(() => {});
      const res = await fetch('/api/practice/packs/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ attemptId: examAttemptId, isAutoSubmit }),
      });
      const data = await res.json();
      if (data.evaluation) {
        setEvaluation(data.evaluation);
        setHistory((prev) => [data.evaluation.attempt, ...prev]);
        setExamStage('done');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (examStage !== 'running' || !serverDeadline) return;
    const id = setInterval(() => {
      const s = Math.max(0, Math.floor((new Date(serverDeadline).getTime() - Date.now()) / 1000));
      setRemSecs(s);
      if (s === 0) submitTimedAssessment(true);
    }, 1000);
    return () => clearInterval(id);
  }, [examStage, serverDeadline]); // eslint-disable-line react-hooks/exhaustive-deps

  const runModuleCode = async (qId: string) => {
    const code = localAnswers[qId] || modQuestions.find((q) => q.id === qId)?.starterCode?.[codeLang] || '';
    const res = await fetch('/api/practice/packs/code', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ questionId: qId, language: codeLang, code, mode: 'submit' }),
    });
    const data = await res.json();
    setCodeOutput((prev) => ({
      ...prev,
      [qId]: `[${data.passed ? 'PASSED' : 'FAILED'} • ${data.score}%]\n${data.output}`,
    }));
    if (data.passed) setRevealed((p) => ({ ...p, [qId]: true }));
  };

  // Module progress from solved/history
  const weakTopicsList = Array.from(new Set(history.flatMap((h) => h.weakTopics || [])));

  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 pb-20 space-y-6 animate-fade-in-up">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <Link href="/practice" className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-400 hover:text-blue-600 mb-3">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Practice Hub
          </Link>
          <span className="block text-[10px] font-black uppercase tracking-widest text-violet-600 mb-1">
            Practice Pack C2
          </span>
          <h1 className="text-3xl font-black text-slate-900 tracking-tight">
            Core CS Fundamentals (DSA, DBMS, OS &amp; Networks)
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            20-question diagnostic, 4 deep modules with cheat sheets &amp; flashcards, timed 40-question module test &amp; weak-topic plan.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {([
            { id: 'diagnostic' as const, label: 'Diagnostic (20Q)', icon: Sparkles },
            { id: 'modules' as const, label: '4 CS Modules', icon: Cpu },
            { id: 'timed-40' as const, label: 'Timed 40Q Test', icon: Clock },
            { id: 'study-plan' as const, label: 'Weak-Topic Plan', icon: Layers },
            { id: 'history' as const, label: `History (${history.length})`, icon: History },
            { id: 'resources' as const, label: `Resources (${resources.length})`, icon: BookMarked },
          ]).map((t) => {
            const Icon = t.icon;
            const act = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => {
                  setTab(t.id);
                  if (t.id === 'diagnostic' || t.id === 'timed-40') {
                    setExamStage('idle');
                    setEvaluation(null);
                  }
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 border ${
                  act ? 'bg-violet-600 text-white border-violet-600' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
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
        <PackResourcesTab title="Core CS Fundamentals Resources" howToUse={howToUse} resources={resources} />
      )}

      {tab === 'history' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-3">
          <h2 className="text-base font-extrabold text-slate-900">Diagnostics &amp; Module Test History</h2>
          {history.length === 0 ? (
            <p className="text-sm text-slate-500">Take the 20-question Diagnostic or Timed 40Q Test to populate history.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {history.map((att) => (
                <div key={att.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="font-bold text-slate-900">{att.mode.toUpperCase()}</span>
                    <span className="text-slate-500 ml-2">
                      {att.submittedAt ? new Date(att.submittedAt).toLocaleString() : att.startedAt}
                    </span>
                  </div>
                  <div className="font-black text-violet-700">
                    {att.score}/{att.totalMarks} ({att.percentage}%)
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'study-plan' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
          <h2 className="text-lg font-extrabold text-slate-900">Personalized Weak-Topic Core CS Study Plan</h2>
          {weakTopicsList.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {weakTopicsList.map((wt) => (
                <div key={wt} className="rounded-xl border border-amber-200 bg-amber-50/40 p-4 space-y-1">
                  <span className="text-xs font-black text-amber-800 uppercase">Priority Review Topic</span>
                  <h3 className="text-sm font-extrabold text-slate-900">{wt}</h3>
                  <p className="text-xs text-slate-600">
                    Review module cheat sheet &amp; flip flashcards before retesting this subtopic.
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-600">
              Run the <strong>20-Question Diagnostic</strong> first so PRISM detects your weakest DSA, DBMS, OS, or Networking topics automatically.
            </p>
          )}
        </div>
      )}

      {tab === 'modules' && (
        <div className="space-y-6">
          {/* 4 Module Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {modules.map((m) => {
              const items = CORE_CS_QUESTIONS.filter((q) => q.moduleId === m.id);
              const done = items.filter((q) => revealed[q.id]).length;
              const isAct = selectedMod === m.id;
              return (
                <button
                  key={m.id}
                  onClick={() => {
                    setSelectedMod(m.id);
                    setFlippedCard(null);
                  }}
                  className={`text-left rounded-2xl border p-4 transition-all ${
                    isAct ? 'border-violet-600 bg-violet-50/60 ring-2 ring-violet-100' : 'bg-white border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black uppercase text-violet-700">{m.id.toUpperCase()}</span>
                    <span className="text-[11px] font-bold text-slate-500">
                      {done}/{items.length} done
                    </span>
                  </div>
                  <h3 className="text-sm font-extrabold text-slate-900 mt-1.5">{m.title}</h3>
                  <p className="text-[11px] text-slate-500 mt-1 line-clamp-2">{m.description}</p>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-2xl p-4">
            <div className="flex gap-2">
              {([
                { id: 'practice' as const, label: `Subtopic Drills (${modQuestions.length})` },
                { id: 'cheat-sheet' as const, label: 'Cheat Sheet' },
                { id: 'flashcards' as const, label: `Flashcards (${activeModule.flashcards.length})` },
              ]).map((v) => (
                <button
                  key={v.id}
                  onClick={() => setSubView(v.id)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold ${
                    subView === v.id ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {v.label}
                </button>
              ))}
            </div>
            <div className="text-xs text-slate-500 font-semibold">
              Subtopics: {activeModule.subtopics.join(' • ')}
            </div>
          </div>

          {subView === 'cheat-sheet' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {activeModule.cheatSheet.map((sec) => (
                <div key={sec.heading} className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-2">
                  <h3 className="text-sm font-extrabold text-slate-900">{sec.heading}</h3>
                  <ul className="space-y-1.5 text-xs text-slate-700">
                    {sec.bullets.map((b, i) => (
                      <li key={i}>• {b}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}

          {subView === 'flashcards' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {activeModule.flashcards.map((fc, idx) => {
                const flipped = flippedCard === idx;
                return (
                  <button
                    key={idx}
                    onClick={() => setFlippedCard(flipped ? null : idx)}
                    className={`min-h-[160px] text-left rounded-2xl border p-5 transition-all flex flex-col justify-between ${
                      flipped ? 'bg-violet-600 text-white border-violet-700' : 'bg-white border-slate-200 hover:border-violet-300'
                    }`}
                  >
                    <span className={`text-[10px] font-black uppercase ${flipped ? 'text-violet-200' : 'text-violet-600'}`}>
                      {flipped ? 'Answer' : `Card #${idx + 1} • Click to Flip`}
                    </span>
                    <p className="text-sm font-bold leading-relaxed">{flipped ? fc.back : fc.front}</p>
                  </button>
                );
              })}
            </div>
          )}

          {subView === 'practice' && (
            <div className="space-y-4">
              {modQuestions.map((q, idx) => (
                <div key={q.id} className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-black text-violet-700 uppercase">
                      #{idx + 1} • {q.subtopic} • {q.type.toUpperCase()}
                    </span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700">
                      {q.difficulty}
                    </span>
                  </div>
                  <p className="text-sm font-bold text-slate-900">{q.prompt}</p>

                  {q.type === 'mcq' && q.options && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {q.options.map((opt) => {
                        const chosen = localAnswers[q.id] === opt.label;
                        const isRev = revealed[q.id];
                        const isRight = isRev && q.correctOption === opt.label;
                        return (
                          <button
                            key={opt.label}
                            onClick={() => {
                              setLocalAnswers((p) => ({ ...p, [q.id]: opt.label }));
                              setRevealed((p) => ({ ...p, [q.id]: true }));
                            }}
                            className={`text-left rounded-xl border p-3 text-xs font-semibold ${
                              isRight
                                ? 'border-emerald-500 bg-emerald-50 text-emerald-900'
                                : chosen && isRev
                                  ? 'border-rose-400 bg-rose-50 text-rose-900'
                                  : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                            }`}
                          >
                            <strong>{opt.label}.</strong> {opt.text}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {q.type === 'short' && (
                    <div className="space-y-2">
                      <textarea
                        rows={2}
                        value={localAnswers[q.id] || ''}
                        onChange={(e) => setLocalAnswers((p) => ({ ...p, [q.id]: e.target.value }))}
                        placeholder="Write a concise 2-3 sentence technical answer..."
                        className="w-full rounded-xl border border-slate-200 p-3 text-xs"
                      />
                      <button
                        onClick={() => setRevealed((p) => ({ ...p, [q.id]: true }))}
                        className="px-3.5 py-1.5 rounded-lg bg-violet-600 text-white text-xs font-bold"
                      >
                        Check Sample Answer
                      </button>
                    </div>
                  )}

                  {q.type === 'coding' && (
                    <div className="space-y-2">
                      <div className="flex justify-end">
                        <select
                          value={codeLang}
                          onChange={(e) => setCodeLang(e.target.value as typeof codeLang)}
                          className="rounded-lg border border-slate-200 px-2 py-1 text-xs font-bold"
                        >
                          <option value="c">C</option>
                          <option value="cpp">C++</option>
                          <option value="java">Java</option>
                          <option value="python">Python</option>
                        </select>
                      </div>
                      <div className="border border-slate-800 rounded-xl overflow-hidden">
                        <Editor
                          height="160px"
                          language={codeLang}
                          theme="vs-dark"
                          value={localAnswers[q.id] ?? q.starterCode?.[codeLang] ?? ''}
                          onChange={(v) => setLocalAnswers((p) => ({ ...p, [q.id]: v || '' }))}
                          options={{ minimap: { enabled: false }, fontSize: 12 }}
                        />
                      </div>
                      <button
                        onClick={() => runModuleCode(q.id)}
                        className="px-4 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold"
                      >
                        Evaluate Coding Solution
                      </button>
                      {codeOutput[q.id] && (
                        <pre className="rounded-xl bg-slate-950 text-slate-200 p-2.5 text-xs font-mono whitespace-pre-wrap">
                          {codeOutput[q.id]}
                        </pre>
                      )}
                    </div>
                  )}

                  {revealed[q.id] && (
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-700">
                      <strong>Explanation:</strong> {q.workedSolution}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {(tab === 'diagnostic' || tab === 'timed-40') && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5">
          {examStage === 'idle' && (
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900">
                  {tab === 'diagnostic'
                    ? '20-Question Core CS Diagnostic (5 DSA + 5 DBMS + 5 OS + 5 CN)'
                    : 'Timed 40-Question Comprehensive Core CS Test (40 Minutes)'}
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Runs on server-authoritative deadlines and automatically updates your Weak-Topic Plan &amp; Readiness Index.
                </p>
              </div>
              <button
                onClick={() => startTimedAssessment(tab === 'diagnostic' ? 'diagnostic' : 'core_cs_40', true)}
                disabled={loading}
                className="px-5 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-black inline-flex items-center gap-2 shrink-0"
              >
                <Play className="h-4 w-4 fill-white" />
                {loading ? 'Starting...' : tab === 'diagnostic' ? 'Start 20Q Diagnostic' : 'Start 40Q Timed Test'}
              </button>
            </div>
          )}

          {examStage === 'running' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between bg-slate-900 text-white rounded-xl px-4 py-3">
                <span className="text-xs font-bold">
                  {tab === 'diagnostic' ? 'Diagnostic Mode' : '40Q Core CS Timed Exam'} ({examQuestions.length} Questions)
                </span>
                <div className="flex items-center gap-3">
                  <span className="font-mono text-xs font-bold text-amber-300">
                    {Math.floor(remSecs / 60)}:{(remSecs % 60).toString().padStart(2, '0')}
                  </span>
                  <button
                    onClick={() => submitTimedAssessment(false)}
                    disabled={loading}
                    className="px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-1"
                  >
                    <Send className="h-3.5 w-3.5" /> Submit
                  </button>
                </div>
              </div>

              <div className="space-y-4 max-h-[600px] overflow-y-auto pr-2">
                {examQuestions.map((q, idx) => (
                  <div key={q.id} className="rounded-xl border border-slate-200 p-4 space-y-2.5">
                    <div className="text-xs font-black text-violet-700">
                      Q{idx + 1} • {q.subtopic}
                    </div>
                    <p className="text-sm font-bold text-slate-900">{q.prompt}</p>
                    {q.options ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {q.options.map((opt) => {
                          const sel = examAnswers[q.id]?.selectedOption === opt.label;
                          return (
                            <button
                              key={opt.label}
                              onClick={() =>
                                setExamAnswers((p) => ({
                                  ...p,
                                  [q.id]: { questionId: q.id, selectedOption: opt.label },
                                }))
                              }
                              className={`text-left rounded-lg border p-2.5 text-xs ${
                                sel ? 'border-violet-600 bg-violet-50 font-bold text-violet-900' : 'border-slate-200'
                              }`}
                            >
                              {opt.label}. {opt.text}
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <textarea
                        rows={2}
                        value={examAnswers[q.id]?.selectedOption || ''}
                        onChange={(e) =>
                          setExamAnswers((p) => ({
                            ...p,
                            [q.id]: { questionId: q.id, selectedOption: e.target.value },
                          }))
                        }
                        placeholder="Enter concise answer..."
                        className="w-full rounded-lg border border-slate-200 p-2 text-xs"
                      />
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {examStage === 'done' && evaluation && (
            <div className="space-y-4">
              <div className="flex items-center justify-between bg-emerald-50 border border-emerald-200 rounded-xl p-4">
                <div>
                  <div className="text-xs font-black uppercase text-emerald-800">{evaluation.attempt.readinessEstimate}</div>
                  <div className="text-xl font-black text-slate-900">
                    Score: {evaluation.attempt.score}/{evaluation.attempt.totalMarks} ({evaluation.attempt.percentage}%)
                  </div>
                </div>
                <button
                  onClick={() => setExamStage('idle')}
                  className="px-4 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold inline-flex items-center gap-1"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> New Attempt
                </button>
              </div>
              <div className="space-y-2 max-h-[420px] overflow-y-auto">
                {evaluation.reviewItems.map((r, i) => (
                  <div key={r.id} className="rounded-xl border border-slate-200 p-3 text-xs space-y-1">
                    <div className="font-bold">
                      Q{i + 1} ({r.topic}) — {r.isCorrect ? <CheckCircle2 className="inline h-3.5 w-3.5 text-emerald-600" /> : 'Review Needed'}
                    </div>
                    <p className="text-slate-700">{r.prompt}</p>
                    <p className="text-slate-600"><strong>Explanation:</strong> {r.workedSolution}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
