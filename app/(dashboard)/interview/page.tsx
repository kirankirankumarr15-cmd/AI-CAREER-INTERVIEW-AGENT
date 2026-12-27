'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { useInterviewStore } from '@/store/useInterviewStore';
import { useProfileStore } from '@/store/useProfileStore';
import { InterviewType, InterviewDifficulty, InterviewMode } from '@/types';
import {
  Play,
  Code2,
  UserCheck,
  FileText,
  Shield,
  Clock,
  VideoOff,
  Users,
  ChevronRight,
  Sparkles,
  Info,
  Zap,
  CheckCircle2,
  RefreshCw,
  AlertCircle,
  Cpu,
  Mic,
  Video,
  Briefcase,
  Smile,
  ShieldCheck,
} from 'lucide-react';
import Link from 'next/link';

const TECHNICAL_SUBJECTS = [
  'Data Structures & Algorithms (DSA)',
  'Database Management Systems (DBMS)',
  'Operating Systems & Concurrency',
  'Computer Networks (TCP/IP, HTTP)',
  'Object-Oriented Programming (OOP)',
  'Web Engineering & System Design',
];

export default function InterviewSetupPage() {
  const router = useRouter();
  const { profile } = useProfileStore();
  const { startInterview } = useInterviewStore();

  const [targetRole, setTargetRole] = useState(profile.targetRole || 'Software Developer (SDE)');
  const [companyName, setCompanyName] = useState('General Tech');
  const [experienceLevel, setExperienceLevel] = useState<'Fresh Graduate' | 'Junior (1-2 yrs)' | 'Mid-Level (3+ yrs)'>('Fresh Graduate');
  const [interviewType, setInterviewType] = useState<InterviewType>('Technical');
  const [technicalSubject, setTechnicalSubject] = useState(TECHNICAL_SUBJECTS[0]);
  const [difficulty, setDifficulty] = useState<InterviewDifficulty>('Intermediate');
  const [mode, setMode] = useState<InterviewMode>('Professional');
  const [durationMinutes, setDurationMinutes] = useState<number>(15);
  const [difficultyPolicy, setDifficultyPolicy] = useState<'FIXED' | 'ADAPTIVE' | 'CHALLENGE'>('ADAPTIVE');
  const [questionCount, setQuestionCount] = useState<5 | 8 | 10>(8);
  const [language, setLanguage] = useState<'English' | 'Kannada' | 'Hindi'>('English');
  const [answerMode, setAnswerMode] = useState<'voice' | 'text'>('voice');
  const [useResume, setUseResume] = useState<boolean>(true);
  const [jobDescription, setJobDescription] = useState<string>('');
  const [consentGiven, setConsentGiven] = useState<boolean>(false);
  const [storeAudio, setStoreAudio] = useState<boolean>(false);
  const [micStatus, setMicStatus] = useState<'idle' | 'granted' | 'denied'>('idle');
  const [camStatus, setCamStatus] = useState<'off' | 'granted' | 'denied'>('off');

  const checkMicPermission = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
      setMicStatus('granted');
      setConsentGiven(true);
    } catch {
      setMicStatus('denied');
      setAnswerMode('text');
    }
  };

  const checkCamPermission = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      stream.getTracks().forEach((t) => t.stop());
      setCamStatus('granted');
    } catch {
      setCamStatus('denied');
    }
  };

  // Gemini LLM Connection Test States
  const [testingGemini, setTestingGemini] = useState(false);
  const [showGeminiPanel, setShowGeminiPanel] = useState(false);
  const [geminiResult, setGeminiResult] = useState<{
    success: boolean;
    status: string;
    model: string;
    response: string;
    latencyMs: number;
    error?: string;
  } | null>(null);

  const runGeminiTest = async () => {
    setTestingGemini(true);
    setGeminiResult(null);
    setShowGeminiPanel(true);
    try {
      const res = await fetch('/api/ai/test');
      const data = await res.json();
      setGeminiResult(data);
    } catch (err: any) {
      setGeminiResult({
        success: false,
        status: 'ERROR',
        model: 'gemini-3.5-flash-lite',
        response: '',
        latencyMs: 0,
        error: err?.message || 'Failed to connect to /api/ai/test',
      });
    } finally {
      setTestingGemini(false);
    }
  };

  const handleLaunch = () => {
    startInterview({
      targetRole,
      interviewType,
      difficulty,
      mode,
      companyName: companyName === 'General Tech' ? undefined : companyName,
      experienceLevel,
      technicalSubject: interviewType === 'Technical' ? technicalSubject : undefined,
      durationMinutes,
      difficultyPolicy,
      language,
      answerMode,
      useResume,
      jobDescription,
      questionCount,
      storeAudio,
      consentGiven,
    });
    router.push('/interview/room');
  };

  const targetRoles = [
    'Software Developer (SDE)',
    'Backend Developer',
    'Frontend Developer',
    'Full Stack Developer',
    'Data Analyst',
    'AI/ML Engineer',
  ];

  const interviewTypes = [
    {
      id: 'Technical' as InterviewType,
      title: 'Technical Interview',
      icon: Code2,
      badge: 'Subject Focus',
      description: 'Deep dive into computer science fundamentals, code reasoning, and algorithms.',
    },
    {
      id: 'HR' as InterviewType,
      title: 'HR & Behavioral',
      icon: UserCheck,
      badge: 'Culture & Fit',
      description: 'Situational leadership, conflict resolution, career aspirations, and STAR framework.',
    },
    {
      id: 'Resume-based' as InterviewType,
      title: 'Resume-Grounded',
      icon: FileText,
      badge: 'Verified Data Only',
      description: 'Questions asked strictly and only from your verified projects, skills, and coursework.',
    },
  ];

  const difficulties = [
    { id: 'Beginner' as InterviewDifficulty, label: 'Beginner', desc: 'Core textbook principles & direct definitions' },
    { id: 'Intermediate' as InterviewDifficulty, label: 'Intermediate', desc: 'Standard Tier-1/Tier-2 campus hiring bar' },
    { id: 'Advanced' as InterviewDifficulty, label: 'Advanced', desc: 'Edge cases, scale bottlenecks, and architectural pressure' },
  ];

  const personas = [
    { id: 'Professional' as InterviewMode, label: 'Professional', icon: Briefcase, desc: 'Objective, neutral corporate hiring bar' },
    { id: 'Friendly' as InterviewMode, label: 'Friendly', icon: Smile, desc: 'Supportive tone with gentle hints if you hesitate' },
    { id: 'Strict' as InterviewMode, label: 'Strict', icon: ShieldCheck, desc: 'Demands precise terminology; probes vague assertions' },
    { id: 'Pressure' as InterviewMode, label: 'Pressure', icon: Zap, desc: 'Fast-paced follow-ups and time-budget challenges' },
  ];

  return (
    <div className="max-w-[1000px] mx-auto space-y-8 pb-16 animate-fade-in font-sans px-4 sm:px-6">
      {/* Top Banner for Group Discussion */}
      <div className="bg-gradient-to-r from-indigo-50 to-blue-50 dark:from-slate-900 dark:to-blue-950/40 border border-indigo-200 dark:border-indigo-900/60 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
            <Users className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-indigo-950 dark:text-indigo-200">
                New: AI-Moderated Group Discussion (GD)
              </span>
              <span className="px-2 py-0.5 rounded text-[10px] font-extrabold uppercase tracking-wide bg-indigo-200 text-indigo-900 dark:bg-indigo-900 dark:text-indigo-200">
                Module 3.3
              </span>
            </div>
            <p className="text-[12px] text-slate-600 dark:text-slate-400 mt-0.5">
              Practice placement GD rounds with an AI moderator and opposing AI candidate bots.
            </p>
          </div>
        </div>
        <Link
          href="/interview/gd"
          className="shrink-0 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 transition-colors shadow-sm"
        >
          Explore GD Practice <ChevronRight className="h-4 w-4" />
        </Link>
      </div>

      {/* Header */}
      <div className="text-center space-y-2 mb-8">
        <div className="flex items-center justify-center gap-2">
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300">
            PRISM Module 3.2
          </span>
          <span className="text-xs font-semibold text-slate-500">InterviewAI Simulation Room</span>
        </div>
        <h1 className="text-3xl md:text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight">
          Configure Your Mock Interview
        </h1>
        <p className="text-[13px] text-slate-600 dark:text-slate-400 font-medium max-w-2xl mx-auto leading-relaxed">
          Interactive voice and typed mock interview with AI follow-ups. No mid-session scores. Server-authoritative timer.
        </p>

        {/* Gemini Engine Status & Live Diagnostics Trigger */}
        <div className="pt-2 flex flex-col items-center">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="font-semibold text-emerald-800 dark:text-emerald-300">
              Gemini LLM Connected
            </span>
            <span className="text-slate-400 dark:text-slate-500 text-[11px]">•</span>
            <button
              type="button"
              onClick={runGeminiTest}
              disabled={testingGemini}
              className="text-emerald-700 dark:text-emerald-400 hover:text-emerald-900 dark:hover:text-emerald-200 font-bold underline flex items-center gap-1 cursor-pointer transition-colors"
            >
              {testingGemini ? (
                <>
                  <RefreshCw className="h-3 w-3 animate-spin" />
                  Testing...
                </>
              ) : (
                <>
                  <Zap className="h-3 w-3" />
                  Test Endpoint
                </>
              )}
            </button>
          </div>

          {/* Expandable Live Test Diagnostics Card */}
          {showGeminiPanel && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="w-full max-w-2xl mt-4 text-left p-4 rounded-2xl bg-slate-900 text-slate-100 border border-slate-800 shadow-xl"
            >
              <div className="flex items-center justify-between border-b border-slate-800 pb-2 mb-3">
                <div className="flex items-center gap-2">
                  <Cpu className="h-4 w-4 text-blue-400" />
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                    Gemini LLM Endpoint Diagnostic
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {geminiResult && (
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        geminiResult.success
                          ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                          : 'bg-rose-950 text-rose-400 border border-rose-800'
                      }`}
                    >
                      {geminiResult.status} ({geminiResult.latencyMs}ms)
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowGeminiPanel(false)}
                    className="text-slate-500 hover:text-slate-300 text-xs px-1.5 py-0.5"
                  >
                    ✕
                  </button>
                </div>
              </div>

              <div className="space-y-2 text-xs">
                <div>
                  <span className="text-slate-400 font-semibold">Test Prompt: </span>
                  <span className="text-slate-200 italic font-mono text-[11px]">
                    &quot;You are an AI technical interviewer. Ask a beginner-level Java interview question.&quot;
                  </span>
                </div>

                {testingGemini && (
                  <div className="flex items-center gap-2 text-blue-400 py-3">
                    <RefreshCw className="h-4 w-4 animate-spin" />
                    <span>Sending server-side API request to Google Gemini...</span>
                  </div>
                )}

                {geminiResult && geminiResult.success && (
                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span>Model: <strong className="text-emerald-400">{geminiResult.model}</strong></span>
                      <span>Latency: <strong className="text-emerald-400">{geminiResult.latencyMs}ms</strong></span>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-950 border border-slate-800/80 text-slate-200 text-xs leading-relaxed whitespace-pre-wrap font-sans">
                      {geminiResult.response}
                    </div>
                  </div>
                )}

                {geminiResult && !geminiResult.success && (
                  <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-800 text-rose-300 text-xs flex items-start gap-2">
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold">Connection Failed</p>
                      <p className="text-[11px] mt-0.5">{geminiResult.error}</p>
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </div>
      </div>

      <div className="space-y-6">
        {/* 1. Target Role */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-4">
            1. Target Placement Track
          </h2>
          <div className="flex flex-wrap gap-2.5">
            {targetRoles.map((role) => (
              <motion.button
                key={role}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => setTargetRole(role)}
                className={`px-3.5 py-2 rounded-xl border text-xs font-bold transition-all ${
                  targetRole === role
                    ? 'bg-blue-600 border-blue-600 text-white shadow-sm'
                    : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-blue-400'
                }`}
              >
                {role}
              </motion.button>
            ))}
          </div>
        </div>

        {/* 1.5 Target Company & Experience Level */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Target Company Style
            </h2>
            <div className="grid grid-cols-3 gap-2">
              {['General Tech', 'Google', 'Amazon', 'Microsoft', 'TCS', 'Infosys'].map((comp) => (
                <button
                  type="button"
                  key={comp}
                  onClick={() => setCompanyName(comp)}
                  className={`p-2.5 rounded-xl border text-xs font-bold transition-all text-center ${
                    companyName === comp
                      ? 'bg-blue-600 border-blue-600 text-white shadow-sm'
                      : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-blue-400'
                  }`}
                >
                  {comp}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Candidate Experience Level
            </h2>
            <div className="space-y-2">
              {[
                { id: 'Fresh Graduate' as const, label: 'Fresh Graduate / Final Year', desc: 'Core fundamentals & university projects' },
                { id: 'Junior (1-2 yrs)' as const, label: 'Junior Engineer (1-2 yrs)', desc: 'Production debugging & API mechanics' },
                { id: 'Mid-Level (3+ yrs)' as const, label: 'Mid-Level Engineer (3+ yrs)', desc: 'Distributed scaling & system architecture' },
              ].map((lvl) => (
                <div
                  key={lvl.id}
                  onClick={() => setExperienceLevel(lvl.id)}
                  className={`p-2.5 rounded-xl border cursor-pointer transition-all flex items-center justify-between ${
                    experienceLevel === lvl.id
                      ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-950/30'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                  }`}
                >
                  <div>
                    <span className="text-xs font-bold text-slate-900 dark:text-white">{lvl.label}</span>
                    <p className="text-[10px] text-slate-500">{lvl.desc}</p>
                  </div>
                  <input
                    type="radio"
                    checked={experienceLevel === lvl.id}
                    onChange={() => setExperienceLevel(lvl.id)}
                    className="text-blue-600 focus:ring-blue-500"
                  />
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* 2. Three PRISM Core Interview Types */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-4">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            2. Select Interview Round Type
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {interviewTypes.map((type) => {
              const isSelected = interviewType === type.id;
              const Icon = type.icon;
              return (
                <motion.div
                  key={type.id}
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.99 }}
                  onClick={() => setInterviewType(type.id)}
                  className={`cursor-pointer rounded-2xl p-5 border transition-all flex flex-col justify-between ${
                    isSelected
                      ? 'bg-blue-50/70 dark:bg-blue-950/40 border-blue-500 shadow-sm ring-1 ring-blue-500'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div className={`p-2 rounded-xl ${isSelected ? 'bg-blue-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600'}`}>
                        <Icon className="h-5 w-5" />
                      </div>
                      <span className="text-[10px] font-extrabold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                        {type.badge}
                      </span>
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">{type.title}</h3>
                      <p className="text-xs text-slate-500 mt-1 leading-relaxed">{type.description}</p>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>

          {/* Subject Dropdown if Technical is Selected */}
          {interviewType === 'Technical' && (
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2 animate-fade-in">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-blue-600" />
                Select Technical Subject Focus
              </label>
              <select
                value={technicalSubject}
                onChange={(e) => setTechnicalSubject(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium"
              >
                {TECHNICAL_SUBJECTS.map((subj) => (
                  <option key={subj} value={subj}>
                    {subj}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Resume-Grounded Notice if selected */}
          {interviewType === 'Resume-based' && (
            <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200 flex items-start gap-2.5 animate-fade-in">
              <Shield className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
              <div>
                <p className="font-bold">Strict Verification Guard Active</p>
                <p className="mt-0.5 leading-relaxed text-[11px]">
                  All questions will be grounded strictly in your verified profile skills and documented projects from {profile.college || 'PESITM Shivamogga'}. The interviewer will never reference facts outside your verified submissions.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* 3. Duration & Difficulty */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Difficulty */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              3. Difficulty Bar
            </h2>
            <div className="space-y-2">
              {difficulties.map((d) => (
                <div
                  key={d.id}
                  onClick={() => setDifficulty(d.id)}
                  className={`p-3 rounded-xl border cursor-pointer transition-all flex items-center justify-between ${
                    difficulty === d.id
                      ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-950/30'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                  }`}
                >
                  <div>
                    <span className="text-xs font-bold text-slate-900 dark:text-white">{d.label}</span>
                    <p className="text-[11px] text-slate-500">{d.desc}</p>
                  </div>
                  <input
                    type="radio"
                    checked={difficulty === d.id}
                    onChange={() => setDifficulty(d.id)}
                    className="text-blue-600 focus:ring-blue-500"
                  />
                </div>
              ))}
            </div>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
              <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">Interview Mode</p>
              <div className="grid grid-cols-3 gap-2">
                {([
                  { id: 'ADAPTIVE', label: 'Adaptive', desc: 'Auto-adjust' },
                  { id: 'FIXED', label: 'Normal', desc: 'Fixed level' },
                  { id: 'CHALLENGE', label: 'Challenge', desc: 'Higher bar' },
                ] as const).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setDifficultyPolicy(m.id)}
                    className={`p-2 rounded-lg border text-center transition-all ${
                      difficultyPolicy === m.id
                        ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <div className="text-[11px] font-bold">{m.label}</div>
                    <div className="text-[10px] opacity-70">{m.desc}</div>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Duration */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              4. Session Duration
            </h2>
            <div className="space-y-2">
              {[
                { mins: 10, label: '10 Minutes (Express Drill)', desc: '4 adaptive questions • Fast pace' },
                { mins: 15, label: '15 Minutes (Standard Campus Round)', desc: '6 adaptive questions • Recommended' },
                { mins: 20, label: '20 Minutes (Comprehensive Defense)', desc: '8 adaptive questions • In-depth architecture' },
              ].map((dur) => (
                <div
                  key={dur.mins}
                  onClick={() => setDurationMinutes(dur.mins)}
                  className={`p-3 rounded-xl border cursor-pointer transition-all flex items-center justify-between ${
                    durationMinutes === dur.mins
                      ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-950/30'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                  }`}
                >
                  <div>
                    <span className="text-xs font-bold text-slate-900 dark:text-white">{dur.label}</span>
                    <p className="text-[11px] text-slate-500">{dur.desc}</p>
                  </div>
                  <input
                    type="radio"
                    checked={durationMinutes === dur.mins}
                    onChange={() => setDurationMinutes(dur.mins)}
                    className="text-blue-600 focus:ring-blue-500"
                  />
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* 4. Interviewer Persona */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-4">
            5. Interviewer Demeanor & Persona
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
            {personas.map((p) => {
              const isSelected = mode === p.id;
              const Icon = p.icon;
              return (
                <div
                  key={p.id}
                  onClick={() => setMode(p.id)}
                  className={`p-4 rounded-xl border cursor-pointer transition-all ${
                    isSelected
                      ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-950/30 ring-1 ring-blue-500'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                  }`}
                >
                  <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center mb-2">
                    <Icon className="h-4 w-4" />
                  </div>
                  <h4 className="text-xs font-bold text-slate-900 dark:text-white">{p.label}</h4>
                  <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">{p.desc}</p>
                </div>
              );
            })}
          </div>
        </div>

        {/* 6. Questions, Language, Answer Mode & Personalization */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            6. Questions, Language, Answer Mode &amp; Resume Personalization
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Number of Questions
              </label>
              <div className="flex gap-2">
                {([5, 8, 10] as const).map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() => setQuestionCount(cnt)}
                    className={`flex-1 py-2 rounded-xl text-xs font-bold border transition-all ${
                      questionCount === cnt
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {cnt} Qs
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Interview Language
              </label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as 'English' | 'Kannada' | 'Hindi')}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-bold text-slate-800 dark:text-slate-100"
              >
                <option value="English">English</option>
                <option value="Kannada">Kannada</option>
                <option value="Hindi">Hindi</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Answer Mode
              </label>
              <div className="flex gap-2">
                {(['voice', 'text'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setAnswerMode(m)}
                    className={`flex-1 py-2 rounded-xl text-xs font-bold border capitalize transition-all ${
                      answerMode === m
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {m === 'voice' ? 'Voice (Mic)' : 'Text (Typed)'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
            <label className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={useResume}
                onChange={(e) => setUseResume(e.target.checked)}
                className="mt-0.5 rounded text-blue-600 focus:ring-blue-500"
              />
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  Use my resume and projects
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Personalize 1–2 deep-dive questions from your verified Student Profile &amp; Documents Vault.
                </div>
              </div>
            </label>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Optional Job Description (Role-Specific)
              </label>
              <textarea
                rows={2}
                value={jobDescription}
                onChange={(e) => setJobDescription(e.target.value)}
                placeholder="Paste a job description to tailor questions..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>
        </div>

        {/* 7. Mic & Camera Permission Check + Consent + Tips */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Device Check &amp; Explicit Consent
            </h2>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={checkMicPermission}
                className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
              >
                <Mic className="h-3.5 w-3.5 text-blue-600" />
                {micStatus === 'granted' ? 'Mic Ready' : micStatus === 'denied' ? 'Mic Denied (Using Text)' : 'Test Microphone'}
              </button>
              <button
                type="button"
                onClick={checkCamPermission}
                className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
              >
                <Video className="h-3.5 w-3.5 text-slate-500" />
                {camStatus === 'granted' ? 'Camera Ready (Optional)' : 'Camera Off (Optional)'}
              </button>
            </div>
            <label className="flex items-start gap-2.5 text-[11px] text-slate-600 dark:text-slate-400 cursor-pointer">
              <input
                type="checkbox"
                checked={consentGiven}
                onChange={(e) => setConsentGiven(e.target.checked)}
                className="mt-0.5 rounded text-blue-600"
              />
              <span>
                I consent to microphone/camera use during this session. By default only transcripts are saved; AI feedback is for practice.
              </span>
            </label>
            <label className="flex items-start gap-2.5 text-[11px] text-slate-500 cursor-pointer">
              <input
                type="checkbox"
                checked={storeAudio}
                onChange={(e) => setStoreAudio(e.target.checked)}
                className="mt-0.5 rounded text-blue-600"
              />
              <span>Opt-in: Save my voice audio privately in addition to transcripts.</span>
            </label>
          </div>

          <div className="bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-200 dark:border-slate-700/60 p-5 space-y-2 text-xs text-slate-600 dark:text-slate-400">
            <p className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <Info className="h-4 w-4 text-blue-600" /> Quick Interview Tips
            </p>
            <ul className="list-disc pl-4 space-y-1 text-[11px]">
              <li>Speak clearly for ~60–120 seconds per answer; you can edit the transcript before submitting.</li>
              <li>For behavioral questions, structure your answer with <strong>STAR</strong> (Situation, Task, Action, Result).</li>
              <li>If your mic is blocked or unavailable, you can switch to typed answers anytime.</li>
            </ul>
          </div>
        </div>

        {/* Privacy & Engine Guarantees Notice */}
        <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60 flex items-start gap-3 text-xs text-slate-600 dark:text-slate-400">
          <Info className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-semibold text-slate-800 dark:text-slate-200">
              PRISM Simulation Guarantees
            </p>
            <ul className="list-disc pl-4 space-y-0.5 text-[11px]">
              <li>Webcam is <strong>OFF by default</strong> and optional. Video stream is strictly client-side and never saved or uploaded.</li>
              <li>Countdown timer is server-authoritative and resumes gracefully if page is refreshed.</li>
              <li>Detailed 4-metric score (Communication, Technical Accuracy, Structure, Estimated Interview Confidence) and per-question model answers are produced after completion.</li>
            </ul>
          </div>
        </div>

        {/* Launch Button */}
        <div className="pt-2 text-center">
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={handleLaunch}
            className="w-full sm:w-auto px-10 py-3.5 rounded-2xl bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-extrabold text-sm shadow-md shadow-blue-600/25 transition-all flex items-center justify-center gap-2 mx-auto cursor-pointer"
          >
            <Play className="h-4 w-4 fill-white" />
            Enter Interview Simulation Room
          </motion.button>
        </div>
      </div>
    </div>
  );
}
