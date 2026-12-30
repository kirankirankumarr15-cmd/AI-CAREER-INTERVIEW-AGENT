'use client';

import { useState, useEffect, useRef } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { getQuestionById, Question } from '@/lib/practice/questions';
import { usePracticeStore } from '@/store/usePracticeStore';
import {
  ArrowLeft,
  Play,
  Check,
  Lightbulb,
  BookOpen,
  Clock,
  Activity,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Copy,
  Layers,
} from 'lucide-react';
import ReactMarkdown from 'react-markdown';

const Editor = dynamic(() => import('@monaco-editor/react'), {
  ssr: false,
  loading: () => (
    <div className="h-full w-full flex flex-col items-center justify-center bg-[#1e293b] text-slate-400 font-mono text-xs gap-3">
      <div className="w-5 h-5 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
      <span>Loading Code Editor...</span>
    </div>
  ),
});

function getInitialCode(q: Question, lang: string): string {
  if (q.type === 'sql' || lang === 'sql') {
    return q.starterCode?.sql || '-- Write your SQL query here\n\nSELECT * FROM ...';
  }
  if (q.starterCode && q.starterCode[lang]) {
    return q.starterCode[lang];
  }
  switch (lang) {
    case 'c':
      return `#include <stdio.h>\n#include <stdlib.h>\n#include <stdbool.h>\n#include <string.h>\n\n// Solution for: ${q.title}\nint solve() {\n    // Write your C solution here\n    return 0;\n}\n`;
    case 'java':
      return `import java.util.*;\n\n// Solution for: ${q.title}\npublic class Main {\n    public static void main(String[] args) {\n        // Write your Java solution here\n    }\n}\n`;
    case 'cpp':
      return `#include <iostream>\n#include <vector>\n#include <string>\n#include <algorithm>\nusing namespace std;\n\n// Solution for: ${q.title}\nint main() {\n    // Write your C++ solution here\n    return 0;\n}\n`;
    case 'python':
      return `# Solution for: ${q.title}\ndef solve():\n    pass\n\nif __name__ == "__main__":\n    solve()\n`;
    case 'javascript':
    default:
      return `/**\n * Solution for: ${q.title}\n */\nfunction solve() {\n    // Write your JavaScript solution here\n}\n`;
  }
}

export default function SolvePage() {
  const routeParams = useParams();
  const id = (routeParams?.id as string) || '';
  const staticQuestion = getQuestionById(id) || null;
  const [question, setQuestion] = useState<Question | null>(staticQuestion);
  const [loadingRemote, setLoadingRemote] = useState(!staticQuestion);
  const { recordAttempt } = usePracticeStore();

  const [language, setLanguage] = useState<string>(() => (staticQuestion?.type === 'sql' ? 'sql' : 'java'));
  const [code, setCode] = useState<string>('');
  const userEditsRef = useRef<Record<string, string>>({});
  const initializedIdRef = useRef<string>('');

  const [activeTab, setActiveTab] = useState<'description' | 'solution'>('description');
  const [solutionLang, setSolutionLang] = useState<'java' | 'python' | 'cpp'>('java');
  const [revealedHints, setRevealedHints] = useState<number>(0);
  const [consoleTab, setConsoleTab] = useState<'testcase' | 'result'>('testcase');
  const [activeTestCase, setActiveTestCase] = useState(0);
  const [isRunning, setIsRunning] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitBanner, setSubmitBanner] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [output, setOutput] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/practice/questions?id=${encodeURIComponent(id)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.question) {
          setQuestion(data.question);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingRemote(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  useEffect(() => {
    if (question && initializedIdRef.current !== question.id) {
      initializedIdRef.current = question.id;
      const initialLang = question.type === 'sql' ? 'sql' : 'java';
      setLanguage(initialLang);
      const starter = getInitialCode(question, initialLang);
      setCode(starter);
      userEditsRef.current[initialLang] = starter;
    }
  }, [question]);

  const handleLanguageChange = (newLang: string) => {
    if (!question) return;
    userEditsRef.current[language] = code;
    setLanguage(newLang);

    if (userEditsRef.current[newLang]) {
      setCode(userEditsRef.current[newLang]);
    } else {
      const freshStarter = getInitialCode(question, newLang);
      userEditsRef.current[newLang] = freshStarter;
      setCode(freshStarter);
    }
  };

  const handleCodeChange = (newCode: string | undefined) => {
    const val = newCode ?? '';
    setCode(val);
    userEditsRef.current[language] = val;
  };

  if (loadingRemote && !question) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[500px] text-center p-8 bg-[#0f172a] text-slate-300 rounded-2xl border border-slate-800">
        <Clock className="h-7 w-7 animate-spin text-blue-400 mb-3" />
        <p className="text-sm font-semibold">Loading practice problem...</p>
      </div>
    );
  }

  if (!question) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[500px] text-center p-8 bg-[#0f172a] text-slate-200 rounded-2xl border border-slate-800">
        <div className="h-14 w-14 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400 mb-4">
          <AlertCircle className="h-7 w-7" />
        </div>
        <h2 className="text-xl font-black text-white mb-2">Problem Not Found</h2>
        <p className="text-slate-400 text-sm max-w-md mb-6">
          We couldn&apos;t find a problem with identifier <code className="bg-slate-800 text-emerald-400 px-2 py-0.5 rounded font-mono font-bold text-xs">{id}</code>.
        </p>
        <div className="flex items-center gap-3">
          <Link
            href="/practice"
            className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition-colors flex items-center gap-2"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Practice Hub
          </Link>
          <Link
            href="/practice/oop"
            className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition-colors"
          >
            Explore OOP &amp; System Design
          </Link>
        </div>
      </div>
    );
  }

  const handleRunCode = async () => {
    setConsoleTab('result');
    setIsRunning(true);
    setOutput('Running visible test cases on sandbox...');

    try {
      const res = await fetch('/api/code/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          questionId: question.id,
          code,
          language,
          title: question.title,
          description: question.description,
          examples: question.examples,
        }),
      });
      const data = await res.json();
      const timingLine = data.executionTimeMs != null
        ? `\nExecution Time: ${data.executionTimeMs}ms${data.memoryKb ? ` • Memory: ${Math.round(data.memoryKb / 1024)}MB` : ''}`
        : '';
      const complexityLine = data.aiAnalysis?.estimatedTimeComplexity
        ? `\nEstimated Complexity: ${data.aiAnalysis.estimatedTimeComplexity} | Space: ${data.aiAnalysis.estimatedSpaceComplexity}`
        : '';
      setOutput(`${data.output || 'Execution completed.'}${timingLine}${complexityLine}`);

      if (data.passed) {
        await recordAttempt(question.id, question.category, question.topic, true, data.score ?? 100, revealedHints, 120, question.points);
      }
    } catch {
      setOutput('Error connecting to execution server.');
    } finally {
      setIsRunning(false);
    }
  };

  const handleSubmitSolution = async () => {
    setIsSubmitting(true);
    setSubmitBanner(null);
    setConsoleTab('result');
    setOutput('Evaluating against visible & hidden test cases...');

    try {
      let roadmapTaskId: string | undefined;
      try {
        const rawCtx = sessionStorage.getItem('prism_active_roadmap_task');
        if (rawCtx) roadmapTaskId = JSON.parse(rawCtx)?.roadmapTaskId;
      } catch {}

      const res = await fetch('/api/practice/arena/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          questionId: question.id,
          category: question.category,
          language,
          code,
          timeTakenSeconds: 180,
          ...(roadmapTaskId ? { roadmapTaskId } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setOutput(data?.error || 'Evaluation service failed. Code preserved — please retry.');
        setSubmitBanner({
          type: 'error',
          message: data?.error || 'Could not evaluate submission. Please retry.',
        });
        return;
      }

      const verifiedPassed = Boolean(data.passed);
      const verifiedScore = Number(data.score ?? 0);
      await recordAttempt(question.id, question.category, question.topic, verifiedPassed, verifiedScore, revealedHints, 180, question.points);

      const execInfo = data.execution;
      const metricsLine = execInfo?.totalTests
        ? `\nScore: ${verifiedScore}/100 (${execInfo.passedTests}/${execInfo.totalTests} tests passed • Status: ${execInfo.statusDescription})`
        : `\nScore: ${verifiedScore}/100`;
      const complexityLine = execInfo?.aiAnalysis?.estimatedTimeComplexity
        ? `\nEstimated Complexity: Time ${execInfo.aiAnalysis.estimatedTimeComplexity} | Space ${execInfo.aiAnalysis.estimatedSpaceComplexity}`
        : '';
      const tipsLine = Array.isArray(execInfo?.aiAnalysis?.suggestions) && execInfo.aiAnalysis.suggestions.length > 0
        ? `\nSuggestions:\n• ${execInfo.aiAnalysis.suggestions.join('\n• ')}`
        : '';

      setOutput(`${data.output || ''}${metricsLine}${complexityLine}${tipsLine}`.trim());
      setSubmitBanner({
        type: verifiedPassed ? 'success' : 'error',
        message: verifiedPassed
          ? `Accepted (${verifiedScore}/100)! Category Skill Score: ${data.stats?.skillScore ?? '--'}/100 (${data.stats?.solvedCount ?? 1}/${data.stats?.totalCount ?? 36} solved).`
          : `Submission scored ${verifiedScore}/100. Review failed test cases or errors in the console and retry.`,
      });
    } catch {
      setSubmitBanner({
        type: 'error',
        message: 'Network error recording submission. Please retry.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const activeCodeSample = question.codeSamples?.[solutionLang] || '';

  return (
    <div
      data-disable-shortcuts="true"
      onKeyDown={(e) => {
        if (e.target && (e.target as HTMLElement).closest?.('.monaco-editor')) {
          e.stopPropagation();
        }
      }}
      className="flex flex-col h-[calc(100vh-64px)] bg-[#0f172a] text-slate-300 font-sans -m-6 sm:-m-8"
    >
      {/* Top Navbar */}
      <div className="h-12 border-b border-slate-800 bg-[#1e293b] flex items-center justify-between px-4 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href={`/practice/${question.category}`}
            className="text-slate-400 hover:text-white transition-colors p-1 rounded hover:bg-slate-800 inline-flex items-center gap-1 text-xs font-semibold shrink-0"
            title="Back to Category"
          >
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden sm:inline">{question.category.toUpperCase()}</span>
          </Link>
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xs font-black text-slate-500">#{question.number.toString().padStart(3, '0')}</span>
            <span className="text-sm font-bold text-slate-200 truncate">{question.title}</span>
            <span
              className={`ml-1 px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider shrink-0 ${
                question.difficulty === 'Easy'
                  ? 'text-emerald-400 bg-emerald-400/10'
                  : question.difficulty === 'Medium'
                    ? 'text-amber-400 bg-amber-400/10'
                    : 'text-rose-400 bg-rose-400/10'
              }`}
            >
              {question.difficulty}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            onClick={handleRunCode}
            disabled={isRunning}
            className="px-3.5 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 transition-colors disabled:opacity-50"
          >
            {isRunning ? <Clock className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5 fill-white" />}
            {isRunning ? 'Running...' : 'Run Code'}
          </button>
          <button
            onClick={handleSubmitSolution}
            disabled={isSubmitting}
            className="px-3.5 py-1.5 rounded-md bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-1.5 transition-colors disabled:opacity-50"
          >
            {isSubmitting ? <Clock className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
            {isSubmitting ? 'Saving...' : 'Submit'}
          </button>
        </div>
      </div>

      {submitBanner && (
        <div
          className={`px-4 py-2 text-xs font-semibold flex items-center justify-between border-b ${
            submitBanner.type === 'success'
              ? 'bg-emerald-950/80 border-emerald-800 text-emerald-300'
              : 'bg-rose-950/80 border-rose-800 text-rose-300'
          }`}
        >
          <span>{submitBanner.message}</span>
          <Link href={`/practice/${question.category}`} className="underline font-bold">
            View Arena Progress →
          </Link>
        </div>
      )}

      {/* Main Split Layout */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
        {/* Left Panel: Description & Study Guidance */}
        <div className="lg:w-1/2 h-1/2 lg:h-full border-b lg:border-b-0 lg:border-r border-slate-800 flex flex-col bg-[#0f172a] overflow-hidden">
          <div className="flex items-center gap-1 border-b border-slate-800 px-2 pt-2 bg-[#1e293b]">
            <button
              onClick={() => setActiveTab('description')}
              className={`px-4 py-2 text-xs font-bold flex items-center gap-2 rounded-t-lg transition-colors ${
                activeTab === 'description' ? 'bg-[#0f172a] text-slate-200' : 'text-slate-500 hover:text-slate-300'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" /> Description
            </button>
            <button
              onClick={() => setActiveTab('solution')}
              className={`px-4 py-2 text-xs font-bold flex items-center gap-2 rounded-t-lg transition-colors ${
                activeTab === 'solution' ? 'bg-[#0f172a] text-emerald-400' : 'text-slate-500 hover:text-slate-300'
              }`}
            >
              <Lightbulb className="h-3.5 w-3.5" /> Approach &amp; Solution
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-6 custom-scrollbar text-sm text-slate-300 leading-relaxed space-y-6">
            {activeTab === 'description' ? (
              <>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="px-2.5 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-slate-300 font-semibold">
                    {question.subtopic || question.topic}
                  </span>
                  {question.expectedComplexity && (
                    <span className="px-2.5 py-0.5 rounded-full bg-indigo-950/70 border border-indigo-800/60 text-indigo-300 font-semibold">
                      {question.expectedComplexity}
                    </span>
                  )}
                </div>

                <div className="prose prose-invert prose-sm max-w-none prose-pre:bg-slate-800 prose-pre:text-slate-300">
                  <ReactMarkdown>{question.description}</ReactMarkdown>
                </div>

                {question.examples.length > 0 && (
                  <div className="space-y-3">
                    <h3 className="text-sm font-bold text-slate-200">Examples</h3>
                    {question.examples.map((ex, i) => (
                      <div key={i} className="bg-slate-800/50 rounded-lg p-4 border border-slate-800">
                        {ex.input && (
                          <div className="mb-2">
                            <span className="font-bold text-slate-400 text-xs uppercase tracking-wider">Input</span>
                            <code className="block mt-1 text-slate-300 bg-slate-900 px-2 py-1 rounded">{ex.input}</code>
                          </div>
                        )}
                        <div className="mb-2">
                          <span className="font-bold text-slate-400 text-xs uppercase tracking-wider">Output</span>
                          <code className="block mt-1 text-slate-300 bg-slate-900 px-2 py-1 rounded">{ex.output}</code>
                        </div>
                        {ex.explanation && (
                          <p className="text-slate-400 text-xs">{ex.explanation}</p>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {question.hints && question.hints.length > 0 && (
                  <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-extrabold uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
                        <Lightbulb className="h-3.5 w-3.5" /> Hints ({Math.min(revealedHints, question.hints.length)}/{question.hints.length})
                      </h3>
                      {revealedHints < question.hints.length && (
                        <button
                          onClick={() => setRevealedHints((n) => n + 1)}
                          className="text-xs font-bold text-blue-400 hover:text-blue-300"
                        >
                          Reveal Next Hint
                        </button>
                      )}
                    </div>
                    {question.hints.slice(0, revealedHints).map((h, idx) => (
                      <p key={idx} className="text-xs text-slate-300 bg-slate-800/60 rounded-lg p-2.5 border border-slate-800">
                        <span className="font-bold text-amber-300 mr-1.5">Hint {idx + 1}:</span>
                        {h.text}
                      </p>
                    ))}
                  </div>
                )}

                {question.resources && question.resources.length > 0 && (
                  <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-4 space-y-2.5">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                      <Layers className="h-3.5 w-3.5 text-emerald-400" /> Learning Resources
                    </h3>
                    <div className="space-y-2">
                      {question.resources.map((resItem, idx) => (
                        <a
                          key={resItem.id || idx}
                          href={resItem.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-800/40 hover:border-blue-500/50 px-3 py-2 text-xs text-slate-200 transition-colors"
                        >
                          <span className="font-semibold truncate">{resItem.title}</span>
                          <span className="inline-flex items-center gap-1.5 shrink-0">
                            <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[10px] font-bold">
                              Free
                            </span>
                            <ExternalLink className="h-3 w-3 text-slate-400" />
                          </span>
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="space-y-5">
                {question.approach && (
                  <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-blue-400 mb-2">Approach</h3>
                    <p className="text-sm text-slate-300">{question.approach}</p>
                  </div>
                )}

                <div className="bg-emerald-950/30 border border-emerald-900/50 rounded-xl p-4 space-y-2">
                  <h3 className="text-emerald-400 font-bold text-sm flex items-center gap-2">
                    <Check className="h-4 w-4" /> Sample Answer &amp; Explanation
                  </h3>
                  <div className="prose prose-invert prose-sm max-w-none">
                    <ReactMarkdown>{question.explanation}</ReactMarkdown>
                  </div>
                  {question.solution && (
                    <pre className="mt-3 p-3 rounded-lg bg-slate-900/90 text-xs text-slate-300 overflow-x-auto whitespace-pre-wrap">
                      {question.solution}
                    </pre>
                  )}
                </div>

                {question.keyPoints && question.keyPoints.length > 0 && (
                  <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-400 mb-2">Key Takeaways</h3>
                    <ul className="list-disc pl-5 space-y-1 text-xs text-slate-300">
                      {question.keyPoints.map((kp, i) => (
                        <li key={i}>{kp}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {question.followUps && question.followUps.length > 0 && (
                  <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-amber-400 mb-2">Interview Follow-up Questions</h3>
                    <ul className="list-disc pl-5 space-y-1 text-xs text-slate-300">
                      {question.followUps.map((fq, i) => (
                        <li key={i}>{fq}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {question.codeSamples && (question.codeSamples.java || question.codeSamples.python || question.codeSamples.cpp) && (
                  <div className="bg-[#1e293b] rounded-xl overflow-hidden border border-slate-800">
                    <div className="bg-slate-900 px-3 py-2 flex items-center justify-between border-b border-slate-800">
                      <div className="flex items-center gap-1.5">
                        {(['java', 'python', 'cpp'] as const).map((lang) => (
                          question.codeSamples?.[lang] ? (
                            <button
                              key={lang}
                              onClick={() => setSolutionLang(lang)}
                              className={`px-2.5 py-1 rounded text-[11px] font-bold uppercase ${
                                solutionLang === lang
                                  ? 'bg-blue-600 text-white'
                                  : 'bg-slate-800 text-slate-400 hover:text-slate-200'
                              }`}
                            >
                              {lang === 'cpp' ? 'C++' : lang}
                            </button>
                          ) : null
                        ))}
                      </div>
                      {activeCodeSample && (
                        <button
                          onClick={() => {
                            handleLanguageChange(solutionLang);
                            handleCodeChange(activeCodeSample);
                          }}
                          className="text-[11px] font-bold text-emerald-400 hover:text-emerald-300 inline-flex items-center gap-1"
                        >
                          <Copy className="h-3 w-3" /> Load into Editor
                        </button>
                      )}
                    </div>
                    <pre className="p-4 text-xs font-mono text-slate-200 overflow-x-auto">
                      <code>{activeCodeSample}</code>
                    </pre>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right Panel: Editor & Output */}
        <div className="lg:w-1/2 h-1/2 lg:h-full flex flex-col bg-[#1e293b]">
          {/* Editor Toolbar */}
          <div className="h-10 border-b border-slate-800 bg-[#1e293b] flex items-center px-4 shrink-0">
            <select
              value={language}
              onChange={(e) => handleLanguageChange(e.target.value)}
              className="bg-slate-800 border border-slate-700 text-slate-300 text-xs font-bold rounded px-2.5 py-1 outline-none focus:border-emerald-500 cursor-pointer"
            >
              <option value="java">Java (OpenJDK 21)</option>
              <option value="python">Python 3.12</option>
              <option value="cpp">C++ (G++ 17)</option>
              <option value="c">C (GCC 13)</option>
              <option value="javascript">JavaScript (Node.js 20)</option>
              <option value="sql">SQL (PostgreSQL 16)</option>
            </select>
          </div>

          {/* Editor Container */}
          <div className="flex-1 min-h-0 relative">
            <Editor
              height="100%"
              language={language === 'c' ? 'c' : language === 'cpp' ? 'cpp' : language}
              theme="vs-dark"
              value={code}
              onChange={handleCodeChange}
              options={{
                minimap: { enabled: false },
                fontSize: 14,
                fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
                lineHeight: 22,
                padding: { top: 14 },
                scrollBeyondLastLine: false,
                smoothScrolling: true,
              }}
            />
          </div>

          {/* Output / Console Panel */}
          <div className="h-[230px] border-t border-slate-800 bg-[#1e293b] flex flex-col shrink-0">
            <div className="flex items-center gap-2 px-2 pt-2 bg-[#1e293b] border-b border-slate-800">
              <button
                onClick={() => setConsoleTab('testcase')}
                className={`px-4 py-2 text-xs font-bold flex items-center gap-1.5 rounded-t-lg transition-colors ${
                  consoleTab === 'testcase' ? 'bg-[#0f172a] text-slate-200' : 'text-slate-500 hover:text-slate-300'
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" /> Testcase
              </button>
              <button
                onClick={() => setConsoleTab('result')}
                className={`px-4 py-2 text-xs font-bold flex items-center gap-1.5 rounded-t-lg transition-colors ${
                  consoleTab === 'result' ? 'bg-[#0f172a] text-emerald-400' : 'text-slate-500 hover:text-slate-300'
                }`}
              >
                <Activity className="h-3.5 w-3.5" /> Test Result
              </button>
            </div>

            <div className="flex-1 bg-[#0f172a] overflow-hidden flex flex-col">
              {consoleTab === 'testcase' ? (
                <div className="p-4 h-full flex flex-col">
                  {question.examples.length > 0 ? (
                    <>
                      <div className="flex items-center gap-2 mb-3 overflow-x-auto custom-scrollbar pb-1">
                        {question.examples.map((_, i) => (
                          <button
                            key={i}
                            onClick={() => setActiveTestCase(i)}
                            className={`px-3 py-1 rounded-lg text-xs font-bold whitespace-nowrap transition-colors ${
                              activeTestCase === i
                                ? 'bg-slate-700 text-white'
                                : 'bg-slate-800/50 text-slate-400 hover:bg-slate-800'
                            }`}
                          >
                            Case {i + 1}
                          </button>
                        ))}
                      </div>
                      {question.examples[activeTestCase] && (
                        <div className="flex-1 overflow-y-auto custom-scrollbar space-y-2 pr-2">
                          {question.examples[activeTestCase].input && (
                            <div className="bg-slate-800/50 border border-slate-700/50 rounded-lg p-2.5 text-xs font-mono text-slate-300">
                              Input: {question.examples[activeTestCase].input}
                            </div>
                          )}
                          <div className="bg-slate-800/50 border border-slate-700/50 rounded-lg p-2.5 text-xs font-mono text-slate-300">
                            Expected Output: {question.examples[activeTestCase].output}
                          </div>
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="h-full flex items-center justify-center text-slate-500 text-xs">
                      Conceptual / Architecture prompt — review Approach &amp; Solution or test your own code and click Submit when ready.
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex-1 p-4 overflow-y-auto font-mono text-xs">
                  {output ? (
                    <div className="text-slate-300 whitespace-pre-wrap">{output}</div>
                  ) : (
                    <div className="h-full flex items-center justify-center text-slate-500 text-xs">
                      Run your code or click Submit to record progress.
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
