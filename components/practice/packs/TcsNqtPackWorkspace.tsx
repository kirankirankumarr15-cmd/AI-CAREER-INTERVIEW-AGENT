'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import {
  Clock,
  AlertTriangle,
  CheckCircle2,
  Flag,
  ChevronLeft,
  ChevronRight,
  Send,
  Play,
  RotateCcw,
  ExternalLink,
  History,
  BookMarked,
  Sparkles,
  Award,
  ArrowLeft,
} from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { PackResourcesTab } from '@/components/practice/PackResourcesTab';
import type { TestBlueprint } from '@/lib/practice/packs/blueprints';
import type { PackAttemptAnswer, PackAttemptRecord } from '@/lib/practice/packs/packEngineServer';
import type { PackQuestionPublic } from '@/lib/practice/packs/tcsSetsBank';
import type { PracticeResourceItem } from '@/lib/practice/resourcesCatalog';

const Editor = dynamic(() => import('@monaco-editor/react'), {
  ssr: false,
  loading: () => (
    <div className="h-[260px] flex items-center justify-center bg-slate-900 text-slate-400 text-xs font-mono">
      Loading Coding Editor...
    </div>
  ),
});

interface Props {
  initialTab?: string;
  initialAction?: string;
  blueprints: TestBlueprint[];
  activeAttempt: PackAttemptRecord | null;
  completedAttempts: PackAttemptRecord[];
  resources: PracticeResourceItem[];
  howToUse: string;
}

interface EvaluationData {
  attempt: PackAttemptRecord;
  reviewItems: Array<{
    id: string;
    sectionId: string;
    topic: string;
    type: string;
    difficulty: string;
    prompt: string;
    options?: Array<{ label: string; text: string }>;
    userAnswer: string | null;
    correctOption: string | null;
    isCorrect: boolean;
    timeSpentSecs: number;
    workedSolution: string;
  }>;
  recommendedResources: PracticeResourceItem[];
}

function formatMMSS(totalSecs: number) {
  const s = Math.max(0, Math.floor(totalSecs));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) return `${h}:${m.toString().padStart(2, '0')}:${rem.toString().padStart(2, '0')}`;
  return `${m.toString().padStart(2, '0')}:${rem.toString().padStart(2, '0')}`;
}

export function TcsNqtPackWorkspace({
  initialTab = 'exam',
  initialAction,
  blueprints,
  activeAttempt,
  completedAttempts: initialHistory,
  resources,
  howToUse,
}: Props) {
  const [tab, setTab] = useState<'exam' | 'history' | 'resources'>(
    initialTab === 'history' ? 'history' : initialTab === 'resources' ? 'resources' : 'exam'
  );
  const [selectedBlueprintSlug, setSelectedBlueprintSlug] = useState<string>(
    blueprints[0]?.slug || 'tcs-nqt-pattern'
  );
  const [selectedSet, setSelectedSet] = useState<'A' | 'B' | 'C'>('A');
  const [history, setHistory] = useState<PackAttemptRecord[]>(initialHistory);

  // Active exam state
  const [stage, setStage] = useState<'lobby' | 'running' | 'result'>('lobby');
  const [attemptId, setAttemptId] = useState<string | null>(activeAttempt?.id || null);
  const [activeBlueprint, setActiveBlueprint] = useState<TestBlueprint>(blueprints[0]);
  const [activeSetLabel, setActiveSetLabel] = useState<string>('A');
  const [questions, setQuestions] = useState<PackQuestionPublic[]>([]);
  const [activeSectionIdx, setActiveSectionIdx] = useState<number>(0);
  const [currentIdxInSection, setCurrentIdxInSection] = useState<number>(0);
  const [answers, setAnswers] = useState<Record<string, PackAttemptAnswer>>({});
  const [serverDeadline, setServerDeadline] = useState<string | null>(null);
  const [sectionDeadlines, setSectionDeadlines] = useState<Record<string, string>>({});
  const [remainingSecs, setRemainingSecs] = useState<number>(0);
  const [sectionRemainingSecs, setSectionRemainingSecs] = useState<number>(0);
  const [tabSwitches, setTabSwitches] = useState<number>(0);
  const [tabWarning, setTabWarning] = useState<string | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);

  // Coding editor state
  const [codeLang, setCodeLang] = useState<'c' | 'cpp' | 'java' | 'python'>('java');
  const [codeOutput, setCodeOutput] = useState<string | null>(null);
  const [codeRunning, setCodeRunning] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [evaluation, setEvaluation] = useState<EvaluationData | null>(null);

  const answersRef = useRef(answers);
  answersRef.current = answers;
  const activeSecRef = useRef(activeSectionIdx);
  activeSecRef.current = activeSectionIdx;
  const attemptIdRef = useRef(attemptId);
  attemptIdRef.current = attemptId;

  const hydrateSession = useCallback((session: {
    attemptId: string;
    blueprint: TestBlueprint;
    setLabel: string;
    questions: PackQuestionPublic[];
    serverDeadline: string;
    sectionDeadlines: Record<string, string>;
    activeSectionIndex: number;
    remainingSeconds: number;
    tabSwitches: number;
    answers: Record<string, PackAttemptAnswer>;
  }) => {
    setAttemptId(session.attemptId);
    setActiveBlueprint(session.blueprint);
    setActiveSetLabel(session.setLabel);
    setQuestions(session.questions);
    setServerDeadline(session.serverDeadline);
    setSectionDeadlines(session.sectionDeadlines || {});
    setActiveSectionIdx(session.activeSectionIndex || 0);
    setCurrentIdxInSection(0);
    setRemainingSecs(session.remainingSeconds);
    setTabSwitches(session.tabSwitches || 0);
    setAnswers(session.answers || {});
    setEvaluation(null);
    setStage('running');
  }, []);

  const handleStartOrResume = useCallback(
    async (forceNew: boolean, overrideSet?: 'A' | 'B' | 'C') => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch('/api/practice/packs/start', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            packSlug: 'tcs-nqt',
            blueprintSlug: selectedBlueprintSlug,
            setLabel: forceNew ? overrideSet || selectedSet : undefined,
            forceNew,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Could not start mock test.');

        if (data.expiredAutoSubmitted && data.evaluation) {
          setEvaluation(data.evaluation);
          setStage('result');
          return;
        }
        hydrateSession(data.session);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to initialize test.');
      } finally {
        setLoading(false);
      }
    },
    [selectedBlueprintSlug, selectedSet, hydrateSession]
  );

  useEffect(() => {
    if (initialAction === 'resume' && activeAttempt) {
      handleStartOrResume(false);
    }
  }, [initialAction, activeAttempt, handleStartOrResume]);

  const handleSubmitTest = useCallback(
    async (isAutoSubmit = false) => {
      if (!attemptIdRef.current) return;
      setLoading(true);
      setError(null);
      try {
        await fetch('/api/practice/packs/autosave', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            attemptId: attemptIdRef.current,
            activeSectionIndex: activeSecRef.current,
            answers: answersRef.current,
          }),
        }).catch(() => {});

        const res = await fetch('/api/practice/packs/submit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            attemptId: attemptIdRef.current,
            isAutoSubmit,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Submission failed.');
        setEvaluation(data.evaluation);
        setHistory((prev) => [data.evaluation.attempt, ...prev.filter((h) => h.id !== data.evaluation.attempt.id)]);
        setAttemptId(null);
        setStage('result');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to submit test.');
      } finally {
        setLoading(false);
      }
    },
    []
  );

  // Server-deadline clock + section lock check
  useEffect(() => {
    if (stage !== 'running' || !serverDeadline) return;
    const tick = () => {
      const rem = Math.max(0, Math.floor((new Date(serverDeadline).getTime() - Date.now()) / 1000));
      setRemainingSecs(rem);

      const curSec = activeBlueprint?.sections[activeSecRef.current];
      const secEnd = curSec ? sectionDeadlines[curSec.id] : null;
      if (secEnd) {
        const sRem = Math.max(0, Math.floor((new Date(secEnd).getTime() - Date.now()) / 1000));
        setSectionRemainingSecs(sRem);
        if (sRem === 0 && activeSecRef.current + 1 < activeBlueprint.sections.length) {
          setActiveSectionIdx((i) => Math.min(activeBlueprint.sections.length - 1, i + 1));
          setCurrentIdxInSection(0);
        }
      } else {
        setSectionRemainingSecs(rem);
      }

      if (rem === 0) {
        handleSubmitTest(true);
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [stage, serverDeadline, sectionDeadlines, activeBlueprint, handleSubmitTest]);

  // Autosave every 15s
  useEffect(() => {
    if (stage !== 'running' || !attemptId) return;
    const saveNow = async () => {
      try {
        const res = await fetch('/api/practice/packs/autosave', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            attemptId,
            activeSectionIndex: activeSecRef.current,
            answers: answersRef.current,
          }),
        });
        if (res.status === 410) {
          const data = await res.json();
          if (data.evaluation) {
            setEvaluation(data.evaluation);
            setStage('result');
          }
          return;
        }
        if (res.ok) {
          setLastSavedAt(new Date().toLocaleTimeString());
        }
      } catch {}
    };
    const id = setInterval(saveNow, 15000);
    return () => clearInterval(id);
  }, [stage, attemptId]);

  // Tab switch proctor warning (warn without blocking)
  useEffect(() => {
    if (stage !== 'running' || !attemptId) return;
    const onVisibility = () => {
      if (document.hidden) {
        setTabSwitches((c) => c + 1);
        setTabWarning('Tab switch recorded. Stay inside the exam window for accurate timed readiness tracking.');
        fetch('/api/practice/packs/autosave', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ attemptId, tabSwitchIncrement: true }),
        }).catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [stage, attemptId]);

  // Per-question active time tracking
  const currentSection = activeBlueprint?.sections[activeSectionIdx];
  const sectionQuestions = questions.filter((q) => q.sectionId === currentSection?.id);
  const currentQuestion = sectionQuestions[currentIdxInSection] || sectionQuestions[0] || null;

  useEffect(() => {
    if (stage !== 'running' || !currentQuestion) return;
    const qId = currentQuestion.id;
    setAnswers((prev) => ({
      ...prev,
      [qId]: { ...(prev[qId] || { questionId: qId }), questionId: qId, isVisited: true },
    }));
    const timer = setInterval(() => {
      setAnswers((prev) => {
        const cur = prev[qId] || { questionId: qId };
        return {
          ...prev,
          [qId]: { ...cur, timeSpentSecs: (cur.timeSpentSecs || 0) + 1 },
        };
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [stage, currentQuestion?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSelectOption = (qId: string, optionLabel: string) => {
    setAnswers((prev) => ({
      ...prev,
      [qId]: { ...(prev[qId] || { questionId: qId }), questionId: qId, selectedOption: optionLabel, isVisited: true },
    }));
  };

  const handleToggleReview = (qId: string) => {
    setAnswers((prev) => {
      const cur = prev[qId] || { questionId: qId };
      return {
        ...prev,
        [qId]: { ...cur, isMarkedReview: !cur.isMarkedReview, isVisited: true },
      };
    });
  };

  const handleRunOrSubmitCoding = async (mode: 'run' | 'submit') => {
    if (!currentQuestion || currentQuestion.type !== 'coding') return;
    const existingCode = answers[currentQuestion.id]?.code ?? currentQuestion.starterCode?.[codeLang] ?? '';
    setCodeRunning(true);
    setCodeOutput(`Running ${mode === 'submit' ? 'visible + hidden' : 'visible sample'} test cases via server sandbox...`);
    try {
      const res = await fetch('/api/practice/packs/code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          attemptId: attemptId || undefined,
          questionId: currentQuestion.id,
          language: codeLang,
          code: existingCode,
          mode,
        }),
      });
      const data = await res.json();
      setCodeOutput(
        `[${data.passed ? 'PASSED' : 'FAILED'} • Score ${data.score ?? 0}% • Engine: ${data.engine}]\n\n${data.output || ''}`
      );
      if (mode === 'submit') {
        setAnswers((prev) => ({
          ...prev,
          [currentQuestion.id]: {
            ...(prev[currentQuestion.id] || { questionId: currentQuestion.id }),
            code: existingCode,
            language: codeLang,
            codingPassed: Boolean(data.passed),
            codingScore: Number(data.score || 0),
          },
        }));
      }
    } catch {
      setCodeOutput('Could not reach code evaluation server. Please retry.');
    } finally {
      setCodeRunning(false);
    }
  };

  const viewPastAttempt = async (id: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/practice/packs/status?attemptId=${encodeURIComponent(id)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not load attempt.');
      if (data.status === 'in_progress' && data.session) {
        hydrateSession(data.session);
      } else if (data.evaluation) {
        setEvaluation(data.evaluation);
        setStage('result');
      }
      setTab('exam');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load past attempt.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 pb-20 space-y-6 animate-fade-in-up">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <Link href="/practice" className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-400 hover:text-blue-600 mb-3">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Practice Hub
          </Link>
          <span className="block text-[10px] font-black uppercase tracking-widest text-blue-600 mb-1">
            Practice Pack C1
          </span>
          <h1 className="text-3xl font-black text-slate-900 tracking-tight">
            TCS NQT &amp; IT Placement Full Mock Test
          </h1>
          <p className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-2">
            <span>Server-authoritative timer, 15s autosave, coding sandbox &amp; answer review.</span>
            <a
              href="https://nextstep.tcs.com"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-bold text-blue-600 hover:underline"
            >
              Pattern may change; check the official TCS page <ExternalLink className="h-3 w-3" />
            </a>
          </p>
        </div>

        <div className="flex items-center gap-3">
          {([
            { id: 'exam' as const, label: stage === 'running' ? 'Active Test' : 'Mock Test', icon: Clock },
            { id: 'history' as const, label: `History (${history.length})`, icon: History },
            { id: 'resources' as const, label: `Resources (${resources.length})`, icon: BookMarked },
          ]).map((t) => {
            const Icon = t.icon;
            const isAct = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors border ${
                  isAct
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-700 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {tab === 'resources' && (
        <PackResourcesTab
          title="TCS NQT & IT Placement Resources"
          howToUse={howToUse}
          resources={resources}
        />
      )}

      {tab === 'history' && (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
          {history.length === 0 ? (
            <div className="p-12 text-center text-sm text-slate-500">
              No completed mock tests yet. Start a simulation in the Mock Test tab!
            </div>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-extrabold uppercase text-slate-500">
                <tr>
                  <th className="py-3 px-5">Mode / Set</th>
                  <th className="py-3 px-4">Score</th>
                  <th className="py-3 px-4">Readiness Estimate</th>
                  <th className="py-3 px-4">Tab Switches</th>
                  <th className="py-3 px-4">Submitted</th>
                  <th className="py-3 px-5 text-right">Review</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {history.map((att) => (
                  <tr key={att.id} className="hover:bg-slate-50">
                    <td className="py-3 px-5 font-bold text-slate-900">
                      {att.mode === 'generic_it' ? 'Generic IT Placement' : 'TCS NQT Pattern'} • Set {att.setLabel}
                    </td>
                    <td className="py-3 px-4 font-black text-blue-700">
                      {att.score}/{att.totalMarks} ({att.percentage}%)
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold text-slate-700">
                      {att.readinessEstimate || 'Completed'}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">{att.tabSwitches}</td>
                    <td className="py-3 px-4 text-xs text-slate-500">
                      {att.submittedAt ? new Date(att.submittedAt).toLocaleString() : '—'}
                    </td>
                    <td className="py-3 px-5 text-right">
                      <button
                        onClick={() => viewPastAttempt(att.id)}
                        className="text-xs font-bold text-blue-600 hover:underline"
                      >
                        View Review →
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {tab === 'exam' && stage === 'lobby' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-6">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900 mb-3">1. Choose Assessment Mode</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {blueprints.map((bp) => {
                  const chosen = selectedBlueprintSlug === bp.slug;
                  return (
                    <button
                      key={bp.slug}
                      onClick={() => setSelectedBlueprintSlug(bp.slug)}
                      className={`text-left rounded-2xl border p-4 transition-all ${
                        chosen ? 'border-blue-600 bg-blue-50/50 ring-2 ring-blue-100' : 'border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-extrabold text-slate-900">{bp.title}</span>
                        <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                          {bp.totalMinutes} min
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{bp.description}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {selectedBlueprintSlug === 'tcs-nqt-pattern' && (
              <div>
                <h2 className="text-sm font-extrabold text-slate-900 mb-2">2. Select Question Paper Set (Original Seeded Sets)</h2>
                <div className="flex flex-wrap gap-3">
                  {(['A', 'B', 'C'] as const).map((s) => (
                    <button
                      key={s}
                      onClick={() => setSelectedSet(s)}
                      className={`px-4 py-2 rounded-xl text-xs font-extrabold border ${
                        selectedSet === s
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      Set {s} (80 MCQs + 2 Coding)
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                Section Breakdown ({blueprints.find((b) => b.slug === selectedBlueprintSlug)?.sections.length || 0} locked sections)
              </h3>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {(blueprints.find((b) => b.slug === selectedBlueprintSlug)?.sections || []).map((sec) => (
                  <div key={sec.id} className="px-4 py-2.5 flex items-center justify-between text-xs bg-white">
                    <div>
                      {sec.part && <span className="font-black text-blue-600 mr-2">{sec.part}</span>}
                      <span className="font-bold text-slate-800">{sec.name}</span>
                    </div>
                    <span className="font-semibold text-slate-500">
                      {sec.count} questions • {sec.minutes} min
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              {activeAttempt && (
                <button
                  onClick={() => handleStartOrResume(false)}
                  disabled={loading}
                  className="px-6 py-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-black inline-flex items-center gap-2 shadow-sm"
                >
                  <Play className="h-4 w-4 fill-white" />
                  Resume In-Progress Session (Set {activeAttempt.setLabel})
                </button>
              )}
              <button
                onClick={() => handleStartOrResume(true)}
                disabled={loading}
                className="px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black inline-flex items-center gap-2 shadow-sm disabled:opacity-50"
              >
                <Play className="h-4 w-4 fill-white" />
                {loading ? 'Starting...' : activeAttempt ? 'Start Fresh Attempt' : 'Start Timed Mock Test'}
              </button>
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6 space-y-4">
            <h3 className="font-extrabold text-slate-900 flex items-center gap-2 text-sm">
              <Sparkles className="h-4 w-4 text-blue-600" />
              Exam Engine Guarantees
            </h3>
            <ul className="space-y-2.5 text-xs text-slate-600 leading-relaxed">
              <li>• <strong>Server-Authoritative Timer:</strong> Countdown &amp; section locks run on server deadlines; refreshing never resets time.</li>
              <li>• <strong>15s Autosave:</strong> All answers &amp; review flags sync automatically so closing the tab can be resumed seamlessly.</li>
              <li>• <strong>Zero Key Leaks:</strong> Answer keys &amp; hidden coding tests never enter browser payloads until final submit.</li>
              <li>• <strong>Sandboxed Coding:</strong> Part B problems evaluate against visible &amp; hidden cases via Judge0 / server verifier.</li>
            </ul>
          </div>
        </div>
      )}

      {tab === 'exam' && stage === 'running' && currentQuestion && (
        <div className="space-y-4">
          {tabWarning && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-900 flex items-center justify-between gap-3">
              <span className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                {tabWarning} (Tab switches: {tabSwitches})
              </span>
              <button onClick={() => setTabWarning(null)} className="underline font-bold">
                Dismiss
              </button>
            </div>
          )}

          {/* Exam Status Header Bar */}
          <div className="bg-slate-900 text-white rounded-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-4 shadow-sm">
            <div className="flex flex-wrap items-center gap-2">
              {activeBlueprint.sections.map((sec, idx) => {
                const secEnd = sectionDeadlines[sec.id];
                const locked = activeBlueprint.sections.length > 1 && secEnd ? Date.now() > new Date(secEnd).getTime() : false;
                return (
                  <button
                    key={sec.id}
                    disabled={locked}
                    onClick={() => {
                      setActiveSectionIdx(idx);
                      setCurrentIdxInSection(0);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                      activeSectionIdx === idx
                        ? 'bg-blue-600 text-white'
                        : locked
                          ? 'bg-slate-800 text-slate-500 cursor-not-allowed line-through'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {sec.name}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-4">
              {lastSavedAt && <span className="text-[11px] text-slate-400">Saved {lastSavedAt}</span>}
              <div className="px-3 py-1.5 rounded-lg bg-slate-800 text-xs font-mono font-bold text-amber-300">
                Section: {formatMMSS(sectionRemainingSecs)}
              </div>
              <div className="px-3 py-1.5 rounded-lg bg-rose-950/60 border border-rose-700/50 text-xs font-mono font-bold text-rose-300">
                Total: {formatMMSS(remainingSecs)}
              </div>
              <button
                onClick={() => handleSubmitTest(false)}
                disabled={loading}
                className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black inline-flex items-center gap-1.5"
              >
                <Send className="h-3.5 w-3.5" />
                Submit Test
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
            {/* Active Question Area */}
            <div className="lg:col-span-3 bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-black text-blue-600">
                    Question {currentIdxInSection + 1} of {sectionQuestions.length}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-slate-100 font-bold text-slate-700">
                    {currentQuestion.subtopic}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-700 font-bold">
                    {currentQuestion.marks} marks
                  </span>
                </div>
                <button
                  onClick={() => handleToggleReview(currentQuestion.id)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 border ${
                    answers[currentQuestion.id]?.isMarkedReview
                      ? 'bg-amber-50 border-amber-300 text-amber-800'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Flag className="h-3.5 w-3.5" />
                  {answers[currentQuestion.id]?.isMarkedReview ? 'Marked for Review' : 'Mark for Review'}
                </button>
              </div>

              <div className="prose prose-sm max-w-none text-slate-900 font-medium">
                <ReactMarkdown>{currentQuestion.prompt}</ReactMarkdown>
              </div>

              {currentQuestion.type === 'mcq' && currentQuestion.options && (
                <div className="space-y-2.5 pt-2">
                  {currentQuestion.options.map((opt) => {
                    const selected = answers[currentQuestion.id]?.selectedOption === opt.label;
                    return (
                      <button
                        key={opt.label}
                        onClick={() => handleSelectOption(currentQuestion.id, opt.label)}
                        className={`w-full text-left rounded-xl border p-4 text-sm flex items-center gap-3 transition-all ${
                          selected
                            ? 'border-blue-600 bg-blue-50 text-blue-900 font-bold'
                            : 'border-slate-200 hover:border-slate-300 text-slate-700'
                        }`}
                      >
                        <span
                          className={`h-7 w-7 rounded-lg flex items-center justify-center text-xs font-black shrink-0 ${
                            selected ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {opt.label}
                        </span>
                        <span>{opt.text}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {currentQuestion.type === 'coding' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <span>
                      Constraints: <strong>{currentQuestion.constraints}</strong> • Time Limit:{' '}
                      <strong>{currentQuestion.timeLimitSec || 2}s</strong> • Memory:{' '}
                      <strong>{currentQuestion.memoryLimitMb || 256} MB</strong>
                    </span>
                    <select
                      value={codeLang}
                      onChange={(e) => setCodeLang(e.target.value as typeof codeLang)}
                      className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-bold text-slate-800"
                    >
                      <option value="c">C</option>
                      <option value="cpp">C++</option>
                      <option value="java">Java</option>
                      <option value="python">Python</option>
                    </select>
                  </div>

                  {currentQuestion.visibleTestCases && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      {currentQuestion.visibleTestCases.map((tc, idx) => (
                        <div key={idx} className="rounded-lg bg-slate-50 border border-slate-200 p-2.5 font-mono">
                          <div className="text-slate-500">Sample {idx + 1}: {tc.input}</div>
                          <div className="text-slate-900 font-bold mt-0.5">Expected: {tc.expectedOutput}</div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="border border-slate-800 rounded-xl overflow-hidden">
                    <Editor
                      height="260px"
                      language={codeLang}
                      theme="vs-dark"
                      value={
                        answers[currentQuestion.id]?.code ??
                        currentQuestion.starterCode?.[codeLang] ??
                        ''
                      }
                      onChange={(val) =>
                        setAnswers((prev) => ({
                          ...prev,
                          [currentQuestion.id]: {
                            ...(prev[currentQuestion.id] || { questionId: currentQuestion.id }),
                            code: val || '',
                            language: codeLang,
                          },
                        }))
                      }
                      options={{ minimap: { enabled: false }, fontSize: 13 }}
                    />
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => handleRunOrSubmitCoding('run')}
                      disabled={codeRunning}
                      className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold"
                    >
                      Run Visible Tests
                    </button>
                    <button
                      onClick={() => handleRunOrSubmitCoding('submit')}
                      disabled={codeRunning}
                      className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold"
                    >
                      Submit Hidden Tests
                    </button>
                  </div>

                  {codeOutput && (
                    <pre className="rounded-xl bg-slate-950 text-slate-200 p-3 text-xs font-mono whitespace-pre-wrap">
                      {codeOutput}
                    </pre>
                  )}
                </div>
              )}

              {/* Navigation Footer */}
              <div className="flex items-center justify-between pt-4 border-t border-slate-100">
                <button
                  onClick={() => setCurrentIdxInSection((i) => Math.max(0, i - 1))}
                  disabled={currentIdxInSection === 0}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 disabled:opacity-40 inline-flex items-center gap-1"
                >
                  <ChevronLeft className="h-4 w-4" /> Previous
                </button>
                <button
                  onClick={() =>
                    setCurrentIdxInSection((i) => Math.min(sectionQuestions.length - 1, i + 1))
                  }
                  disabled={currentIdxInSection >= sectionQuestions.length - 1}
                  className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold disabled:opacity-40 inline-flex items-center gap-1"
                >
                  Next <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* 4-State Question Palette */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4 h-fit">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                Question Palette ({currentSection?.name})
              </h3>
              <div className="grid grid-cols-5 gap-2">
                {sectionQuestions.map((q, idx) => {
                  const st = answers[q.id];
                  const hasAns = Boolean(st?.selectedOption || st?.codingPassed || (st?.code && st.code.length > 30));
                  const flagged = Boolean(st?.isMarkedReview);
                  const visited = Boolean(st?.isVisited);
                  let cls = 'bg-slate-100 text-slate-500 border-slate-200'; // Not visited
                  if (hasAns && flagged) cls = 'bg-violet-600 text-white border-violet-700';
                  else if (flagged) cls = 'bg-amber-400 text-slate-900 border-amber-500';
                  else if (hasAns) cls = 'bg-emerald-600 text-white border-emerald-700';
                  else if (visited) cls = 'bg-rose-50 text-rose-700 border-rose-200';

                  return (
                    <button
                      key={q.id}
                      onClick={() => setCurrentIdxInSection(idx)}
                      className={`h-9 rounded-lg text-xs font-bold border ${cls} ${
                        idx === currentIdxInSection ? 'ring-2 ring-blue-500' : ''
                      }`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-2 pt-3 border-t border-slate-100 text-[10px] font-bold text-slate-600">
                <span className="flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded bg-emerald-600 inline-block" /> Answered
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded bg-amber-400 inline-block" /> Marked Review
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded bg-violet-600 inline-block" /> Ans + Review
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded bg-slate-200 inline-block" /> Not Visited
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'exam' && stage === 'result' && evaluation && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Award className="h-5 w-5 text-blue-600" />
                <span className="text-xs font-black uppercase tracking-wider text-blue-600">
                  {evaluation.attempt.readinessEstimate}
                </span>
              </div>
              <h2 className="text-2xl font-black text-slate-900">
                Score: {evaluation.attempt.score} / {evaluation.attempt.totalMarks} ({evaluation.attempt.percentage}%)
              </h2>
              <p className="text-xs text-slate-500">
                Set {evaluation.attempt.setLabel} • Tab switches logged: {evaluation.attempt.tabSwitches} • Updated Readiness Index &amp; weak topics
              </p>
            </div>
            <button
              onClick={() => {
                const nextSet = evaluation.attempt.setLabel === 'A' ? 'B' : evaluation.attempt.setLabel === 'B' ? 'C' : 'A';
                setSelectedSet(nextSet);
                handleStartOrResume(true, nextSet);
              }}
              className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black inline-flex items-center gap-2"
            >
              <RotateCcw className="h-4 w-4" />
              Retake With Different Set
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
            {evaluation.attempt.sectionScores.map((sec) => (
              <div key={sec.sectionId} className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
                <p className="text-xs font-bold text-slate-500 truncate">{sec.name}</p>
                <p className="text-lg font-black text-slate-900 mt-1">
                  {sec.score}/{sec.maxScore}
                </p>
                <p className="text-[11px] font-semibold text-slate-500 mt-1">
                  {sec.accuracyPct}% acc • {sec.avgTimeSecs}s/Q
                </p>
              </div>
            ))}
          </div>

          {evaluation.attempt.weakTopics.length > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 space-y-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-amber-800">
                Weak Areas Detected (Synced to Readiness &amp; Study Roadmap)
              </h3>
              <div className="flex flex-wrap gap-2">
                {evaluation.attempt.weakTopics.map((wt) => (
                  <span key={wt} className="px-3 py-1 rounded-full bg-white border border-amber-300 text-xs font-bold text-amber-900">
                    {wt}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Worked Solutions Review */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
            <h3 className="text-base font-extrabold text-slate-900">Answer Review &amp; Worked Solutions</h3>
            <div className="space-y-3 max-h-[540px] overflow-y-auto pr-2 custom-scrollbar">
              {evaluation.reviewItems.map((item, idx) => (
                <div
                  key={item.id}
                  className={`rounded-xl border p-4 text-xs space-y-2 ${
                    item.isCorrect ? 'border-emerald-200 bg-emerald-50/30' : 'border-rose-200 bg-rose-50/30'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 font-bold">
                    <span className="text-slate-800">
                      Q{idx + 1} ({item.topic}) — {item.isCorrect ? 'Correct' : 'Incorrect / Unanswered'}
                    </span>
                    <span className="text-slate-500">
                      Your: {item.userAnswer || '—'} | Key: {item.correctOption || 'Graded via Code'} • {item.timeSpentSecs}s
                    </span>
                  </div>
                  <p className="text-slate-700">{item.prompt}</p>
                  <p className="text-slate-600 bg-white rounded-lg border border-slate-200 p-2.5 whitespace-pre-wrap">
                    <strong>Worked Solution:</strong> {item.workedSolution}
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
