'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  ExternalLink,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  Mic,
  BookOpen,
  FileText,
  Building2,
  Send,
  RotateCcw,
} from 'lucide-react';
import { useInterviewStore } from '@/store/useInterviewStore';
import { CompanyPrepTab } from '@/components/jobs/CompanyPrepTab';

export default function JobPrepareKitPage() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const jobId = decodeURIComponent(String(params?.jobId || ''));
  const { startInterview } = useInterviewStore();

  const [snapshot, setSnapshot] = useState<any>(null);
  const [kit, setKit] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const initialTab = searchParams?.get('tab');
  const [tab, setTab] = useState<'overview' | 'resume' | 'interview' | 'company' | 'study' | 'apply'>(
    initialTab === 'company' || initialTab === 'resume' || initialTab === 'interview' || initialTab === 'study' || initialTab === 'apply'
      ? initialTab
      : 'overview'
  );
  const [studyDays, setStudyDays] = useState<3 | 7 | 14>(7);
  const [coverLetter, setCoverLetter] = useState('');
  const [appliedNotice, setAppliedNotice] = useState<string | null>(null);
  const [refreshingCompany, setRefreshingCompany] = useState(false);
  const [companyRefreshError, setCompanyRefreshError] = useState<string | null>(null);

  const loadKit = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      let cachedJob: any = null;
      try {
        const raw = sessionStorage.getItem(`prepare_job_${jobId}`);
        if (raw) cachedJob = JSON.parse(raw);
      } catch {
        // ignore storage errors
      }

      let res = await fetch(`/api/jobs/prepare?jobId=${encodeURIComponent(jobId)}`, {
        credentials: 'same-origin',
        cache: 'no-store',
      });

      if (!res.ok && cachedJob) {
        res = await fetch('/api/jobs/prepare', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({
            id: cachedJob.id || jobId,
            title: cachedJob.title || 'Software Developer',
            company: cachedJob.company || 'Company',
            location: cachedJob.location || '',
            source: cachedJob.source || '',
            applyUrl: cachedJob.applyUrl || '',
            description: cachedJob.description || '',
            requiredSkills: Array.isArray(cachedJob.requiredSkills) ? cachedJob.requiredSkills : [],
          }),
        });
      }

      if (res.status === 401) {
        setErrorMsg('Please sign in to view your preparation workspace.');
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not load preparation kit.');
      setSnapshot(data.snapshot || cachedJob);
      setKit(data.kit);
      setCoverLetter(data.kit?.apply?.coverLetter || '');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not load preparation kit.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (jobId) void loadKit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobId]);

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto space-y-4 animate-pulse">
        <div className="h-24 rounded-2xl bg-slate-200/70 dark:bg-slate-800" />
        <div className="h-64 rounded-2xl bg-slate-200/70 dark:bg-slate-800" />
      </div>
    );
  }

  if (errorMsg || !snapshot || !kit) {
    return (
      <div className="max-w-xl mx-auto my-10 bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900 rounded-2xl p-6 text-center space-y-4">
        <AlertTriangle className="h-8 w-8 text-rose-500 mx-auto" />
        <p className="text-sm font-bold text-slate-900 dark:text-white">
          {errorMsg || 'Preparation kit not found.'}
        </p>
        <div className="flex justify-center gap-3">
          <Link href="/applications" className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold">
            Back to Jobs
          </Link>
          <button
            type="button"
            onClick={loadKit}
            className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Retry
          </button>
        </div>
      </div>
    );
  }

  const handleRefreshCompanyResearch = async () => {
    if (!snapshot) return;
    setRefreshingCompany(true);
    setCompanyRefreshError(null);
    try {
      const res = await fetch('/api/jobs/prepare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          id: snapshot.id || jobId,
          title: snapshot.title || 'Software Engineer',
          company: snapshot.company || 'Company',
          location: snapshot.location || '',
          source: snapshot.source || '',
          applyUrl: snapshot.apply_url || snapshot.applyUrl || '',
          description: snapshot.description || '',
          requiredSkills: Array.isArray(snapshot.required_skills)
            ? snapshot.required_skills
            : Array.isArray(snapshot.requiredSkills)
            ? snapshot.requiredSkills
            : [],
          forceRefresh: true,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to refresh company research.');
      if (data.snapshot) setSnapshot(data.snapshot);
      if (data.kit) setKit(data.kit);
    } catch (err: any) {
      setCompanyRefreshError(err?.message || 'Failed to refresh company research.');
    } finally {
      setRefreshingCompany(false);
    }
  };

  const handleStartMockForJob = () => {
    startInterview({
      targetRole: snapshot.title,
      companyName: snapshot.company,
      interviewType: 'Technical',
      difficulty: 'Beginner',
      mode: 'Professional',
      jobDescription: snapshot.description || '',
      useResume: true,
    });
    router.push('/interview/room');
  };

  const handleMarkApplied = async () => {
    await fetch('/api/applications', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        company: snapshot.company,
        roleTitle: snapshot.title,
        applyUrl: snapshot.apply_url,
        status: 'Submitted',
        coverLetter,
      }),
    });
    setAppliedNotice('Added to your Applications Tracker as Submitted!');
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-16">
      {/* Breadcrumb & Back */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <Link href="/applications" className="hover:text-blue-600 font-bold inline-flex items-center gap-1">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Jobs
          </Link>
          <span>/</span>
          <span className="text-slate-800 dark:text-slate-200 font-semibold truncate max-w-xs">
            {snapshot.company} • {snapshot.title}
          </span>
        </div>
        <span className="px-3 py-1 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 text-xs font-extrabold">
          {kit.overview.matchScore}% Match • {kit.overview.matchReason}
        </span>
      </div>

      {/* Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
        <div className="text-xs font-bold text-blue-600">{snapshot.company}</div>
        <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white mt-0.5">
          {snapshot.title}
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          {snapshot.location || 'Location not specified'} • {snapshot.source || 'Job Feed'}
        </p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
        {([
          { id: 'overview', label: 'Overview', icon: Sparkles },
          { id: 'resume', label: 'Resume Fit', icon: FileText },
          { id: 'interview', label: 'Interview Prep', icon: Mic },
          { id: 'company', label: 'Company Prep', icon: Building2 },
          { id: 'study', label: 'Study Plan', icon: BookOpen },
          { id: 'apply', label: 'Apply', icon: Send },
        ] as const).map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
                tab === t.id
                  ? 'bg-blue-600 text-white'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200'
              }`}
            >
              <Icon className="h-3.5 w-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
        {tab === 'overview' && (
          <div className="space-y-4">
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {kit.overview.companySummary}
            </p>
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 space-y-2">
                <div className="text-xs font-extrabold text-emerald-700 dark:text-emerald-300">
                  Matched Skills ({kit.overview.matchedSkills.length})
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {kit.overview.matchedSkills.length > 0 ? (
                    kit.overview.matchedSkills.map((s: string) => (
                      <span key={s} className="px-2 py-0.5 rounded-full bg-white dark:bg-slate-900 text-xs font-semibold">
                        {s}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-slate-500">Add skills in Student Profile to see matches.</span>
                  )}
                </div>
              </div>
              <div className="p-4 rounded-xl bg-rose-50/60 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 space-y-2">
                <div className="text-xs font-extrabold text-rose-700 dark:text-rose-300">
                  Missing Skills ({kit.overview.missingSkills.length})
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {kit.overview.missingSkills.map((s: string) => (
                    <span key={s} className="px-2 py-0.5 rounded-full bg-white dark:bg-slate-900 text-xs font-semibold">
                      {s}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === 'resume' && (
          <div className="space-y-3">
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Run a full 34-point ATS keyword audit or tailor your resume for <strong>{snapshot.title}</strong> without inventing any skills.
            </p>
            <div className="flex flex-wrap gap-2">
              <Link href="/resume/ats" className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold">
                Open ATS Analyzer
              </Link>
              <Link href="/resume" className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold">
                Tailor Resume in Studio
              </Link>
            </div>
          </div>
        )}

        {tab === 'interview' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Likely Technical &amp; HR Questions
              </h2>
              <button
                type="button"
                onClick={handleStartMockForJob}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Mic className="h-3.5 w-3.5" /> Start mock interview for this job
              </button>
            </div>
            <ul className="space-y-2 list-disc pl-5 text-xs text-slate-700 dark:text-slate-300">
              {kit.interviewPrep.technicalQuestions.map((q: string, i: number) => (
                <li key={i}>{q}</li>
              ))}
              {kit.interviewPrep.hrQuestions.map((q: string, i: number) => (
                <li key={`hr-${i}`}>{q}</li>
              ))}
            </ul>
          </div>
        )}

        {tab === 'company' && kit?.companyPrep && (
          <CompanyPrepTab
            snapshot={snapshot}
            companyPrep={kit.companyPrep}
            refreshing={refreshingCompany}
            refreshError={companyRefreshError}
            onRefreshResearch={handleRefreshCompanyResearch}
            onStartMockInterview={handleStartMockForJob}
          />
        )}

        {tab === 'study' && (
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              {([3, 7, 14] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setStudyDays(d)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                    studyDays === d ? 'bg-blue-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {d}-Day Plan
                </button>
              ))}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Focus on: <strong>{kit.studyPlan.focusSkills.join(', ')}</strong> over {studyDays} days.
            </p>
            <div className="flex gap-2">
              <Link href="/practice" className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold">
                Open Practice Arena
              </Link>
              <Link href="/learn" className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold">
                Open Learning Roadmap
              </Link>
            </div>
          </div>
        )}

        {tab === 'apply' && (
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Editable Cover Letter
              </label>
              <textarea
                rows={7}
                value={coverLetter}
                onChange={(e) => setCoverLetter(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-3 text-xs text-slate-800 dark:text-slate-100"
              />
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {snapshot.apply_url && (
                <a
                  href={snapshot.apply_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
                >
                  Open company application page <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
              <button
                type="button"
                onClick={handleMarkApplied}
                className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <CheckCircle2 className="h-3.5 w-3.5" /> Did you apply? Mark as Submitted
              </button>
            </div>
            {appliedNotice && (
              <p className="text-xs font-bold text-emerald-600">{appliedNotice}</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
