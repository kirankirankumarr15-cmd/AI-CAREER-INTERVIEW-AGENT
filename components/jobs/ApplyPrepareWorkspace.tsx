'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ExternalLink,
  Sparkles,
  FileText,
  CheckCircle2,
  AlertTriangle,
  Mic,
  Copy,
  Download,
  RotateCcw,
  BookmarkCheck,
  ListChecks,
  Upload,
  Briefcase,
  Check,
} from 'lucide-react';
import type { StoredJobListing, ChecklistState, TrackerStatus } from '@/lib/jobs/jobListingsStore';
import { useProfileStore } from '@/store/useProfileStore';
import { useInterviewStore } from '@/store/useInterviewStore';

interface PrepKitPayload {
  summary: {
    bullets: string[];
    requiredSkills: string[];
    niceToHaveSkills: string[];
    descriptionLimited: boolean;
    note?: string;
  };
  resumeMatch: {
    score: number;
    matchedSkills: string[];
    missingSkills: string[];
    top5Fixes: string[];
  };
  tailoredBullets: string[];
  coverLetter: string;
  interviewQuestions: Array<{
    question: string;
    category: 'Technical' | 'Behavioral' | 'Role-Specific';
    focusTip: string;
  }>;
}

interface PrimaryResumeMeta {
  id: string;
  name: string;
  isPrimary: boolean;
}

interface ApplyPrepareWorkspaceProps {
  job: StoredJobListing;
  initialPrimaryResume: PrimaryResumeMeta | null;
  initialKit: PrepKitPayload | null;
  initialChecklist: ChecklistState;
  initialTrackerStatus: TrackerStatus;
  initialCoverLetter: string;
}

const TRACKER_STATUSES: TrackerStatus[] = ['Saved', 'Applied', 'Interview', 'Offer', 'Rejected'];

const CHECKLIST_ITEMS: Array<{ key: keyof ChecklistState; label: string }> = [
  { key: 'resume_updated', label: 'Resume updated with matched keywords' },
  { key: 'cover_letter_ready', label: 'Cover letter customized and reviewed' },
  { key: 'portfolio_link', label: 'Portfolio / GitHub links verified' },
  { key: 'applied', label: 'Submitted application on company portal' },
];

function formatPostedDate(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return 'Recently posted';
  const days = Math.max(0, Math.floor((Date.now() - ts) / (24 * 60 * 60 * 1000)));
  if (days === 0) return 'Today';
  if (days === 1) return '1 day ago';
  if (days < 30) return `${days} days ago`;
  return new Date(ts).toLocaleDateString();
}

function getSafeExternalUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export function ApplyPrepareWorkspace({
  job,
  initialPrimaryResume,
  initialKit,
  initialChecklist,
  initialTrackerStatus,
  initialCoverLetter,
}: ApplyPrepareWorkspaceProps) {
  const router = useRouter();
  const { profile, skills, projects, experiences } = useProfileStore();
  const { startInterview } = useInterviewStore();

  const [kit, setKit] = useState<PrepKitPayload | null>(initialKit);
  const [primaryResume, setPrimaryResume] = useState<PrimaryResumeMeta | null>(initialPrimaryResume);
  const [aiLoading, setAiLoading] = useState(!initialKit);
  const [aiError, setAiError] = useState<string | null>(null);

  const [coverLetter, setCoverLetter] = useState<string>(
    initialCoverLetter || initialKit?.coverLetter || ''
  );
  const [checklist, setChecklist] = useState<ChecklistState>(initialChecklist);
  const [trackerStatus, setTrackerStatus] = useState<TrackerStatus>(initialTrackerStatus);

  const [savingMeta, setSavingMeta] = useState(false);
  const [metaError, setMetaError] = useState<string | null>(null);
  const [metaNotice, setMetaNotice] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const safeApplyUrl = getSafeExternalUrl(job.apply_url);

  const generateAiPrep = useCallback(
    async (forceRefresh = false) => {
      setAiLoading(true);
      setAiError(null);
      try {
        const res = await fetch('/api/apply/prepare', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            jobId: job.id,
            forceRefresh,
            profileContext: {
              fullName: profile.fullName || undefined,
              targetRole: profile.targetRole || undefined,
              skills: skills.map((s) => s.name).filter(Boolean),
              projects: projects.map((p) => ({
                title: p.title,
                techStack: p.techStack,
                description: p.description,
              })),
              experiences: experiences.map((e) => ({
                role: e.role,
                company: e.company,
                description: e.description,
              })),
            },
          }),
        });

        const data = await res.json().catch(() => ({}));
        if (res.status === 401) {
          throw new Error('Your session expired. Please sign in and retry.');
        }
        if (!res.ok) {
          throw new Error(data.error || `AI preparation failed (HTTP ${res.status}).`);
        }

        if (data.primaryResume !== undefined) setPrimaryResume(data.primaryResume);
        if (data.kit) {
          setKit(data.kit);
          setCoverLetter((prev) => prev || data.coverLetter || data.kit.coverLetter || '');
        }
        if (data.checklist) setChecklist(data.checklist);
        if (data.trackerStatus) setTrackerStatus(data.trackerStatus);
      } catch (err) {
        setAiError(err instanceof Error ? err.message : 'Failed to generate AI preparation.');
      } finally {
        setAiLoading(false);
      }
    },
    [job.id, profile.fullName, profile.targetRole, skills, projects, experiences]
  );

  useEffect(() => {
    if (!initialKit) {
      void generateAiPrep(false);
    }
    // Run once on mount when cached kit is absent
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job.id]);

  const persistPrepState = async (patch: {
    checklist?: ChecklistState;
    trackerStatus?: TrackerStatus;
    coverLetter?: string;
  }) => {
    setSavingMeta(true);
    setMetaError(null);
    setMetaNotice(null);
    try {
      const res = await fetch('/api/apply/prepare', {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jobId: job.id, ...patch }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Could not save preparation state.');
      }
      if (data.checklist) setChecklist(data.checklist);
      if (data.trackerStatus) setTrackerStatus(data.trackerStatus);
      setMetaNotice('Saved to your preparation tracker.');
    } catch (err) {
      setMetaError(err instanceof Error ? err.message : 'Could not save changes.');
    } finally {
      setSavingMeta(false);
    }
  };

  const handleToggleChecklist = (key: keyof ChecklistState) => {
    const next = { ...checklist, [key]: !checklist[key] };
    setChecklist(next);
    void persistPrepState({ checklist: next });
  };

  const handleStatusChange = (status: TrackerStatus) => {
    setTrackerStatus(status);
    void persistPrepState({ trackerStatus: status });
  };

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      setMetaError('Clipboard copy failed. Please copy the text manually.');
    }
  };

  const handleDownloadCoverLetter = () => {
    const blob = new Blob([coverLetter || ''], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${job.company.replace(/[^a-z0-9]/gi, '_')}_${job.title.replace(/[^a-z0-9]/gi, '_')}_Cover_Letter.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handlePracticeInterview = () => {
    startInterview({
      targetRole: job.title,
      companyName: job.company,
      interviewType: 'Technical',
      difficulty: 'Beginner',
      mode: 'Professional',
      jobDescription: job.description || `${job.title} at ${job.company}`,
      useResume: true,
    });
    router.push('/interview/room');
  };

  const renderSectionState = (sectionName: string, content: React.ReactNode) => {
    if (aiLoading) {
      return (
        <div className="space-y-2.5 animate-pulse" aria-label={`Loading ${sectionName}`}>
          <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-3/4" />
          <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-5/6" />
          <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-2/3" />
        </div>
      );
    }
    if (aiError) {
      return (
        <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-rose-700 dark:text-rose-300">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Could not load {sectionName}</p>
              <p className="mt-0.5 opacity-90">{aiError}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => generateAiPrep(true)}
            className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Retry
          </button>
        </div>
      );
    }
    if (!kit) {
      return (
        <div className="text-xs text-slate-500 flex items-center justify-between gap-2">
          <span>No preparation data generated yet.</span>
          <button
            type="button"
            onClick={() => generateAiPrep(true)}
            className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-bold"
          >
            Generate
          </button>
        </div>
      );
    }
    return content;
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-16 font-sans">
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <Link
            href="/applications"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-blue-600"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to jobs
          </Link>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => generateAiPrep(true)}
              disabled={aiLoading}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Refresh AI Prep
            </button>
            {safeApplyUrl ? (
              <a
                href={safeApplyUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                Apply Now <ExternalLink className="h-3.5 w-3.5" />
              </a>
            ) : (
              <span className="px-3 py-2 rounded-xl bg-slate-100 text-slate-500 text-xs font-semibold">
                Apply URL unavailable
              </span>
            )}
          </div>
        </div>

        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-2xl bg-blue-600 text-white font-black text-base flex items-center justify-center shrink-0 shadow-sm overflow-hidden">
            {job.company_logo ? (
              <img src={job.company_logo} alt={job.company} className="w-full h-full object-contain bg-white p-1" />
            ) : (
              job.company.slice(0, 2).toUpperCase()
            )}
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-blue-600 dark:text-blue-400">{job.company}</div>
            <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white mt-0.5 break-words">
              {job.title}
            </h1>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-1.5">
              <span>{job.location}</span>
              <span>•</span>
              <span className="capitalize">{job.work_mode}</span>
              <span>•</span>
              <span>{job.source}</span>
              <span>•</span>
              <span>Posted {formatPostedDate(job.posted_at)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Top row: Card 6 (Checklist) + Card 7 (Save to Tracker) */}
      <div className="grid md:grid-cols-2 gap-6">
        {/* Card 6: Application Checklist */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <ListChecks className="h-4 w-4 text-blue-600" /> Application Checklist
            </h2>
            {savingMeta && <span className="text-[11px] text-slate-400">Saving...</span>}
          </div>
          <div className="space-y-2">
            {CHECKLIST_ITEMS.map((item) => (
              <label
                key={item.key}
                className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-200 p-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={checklist[item.key]}
                  onChange={() => handleToggleChecklist(item.key)}
                  className="h-4 w-4 rounded border-slate-300 text-blue-600"
                />
                <span className={checklist[item.key] ? 'line-through text-slate-400' : ''}>
                  {item.label}
                </span>
              </label>
            ))}
          </div>
        </section>

        {/* Card 7: Save to Tracker */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-3">
          <h2 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <BookmarkCheck className="h-4 w-4 text-emerald-600" /> Save to Application Tracker
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Track your application stage for {job.company}. Changes sync directly to your tracker.
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            {TRACKER_STATUSES.map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => handleStatusChange(status)}
                disabled={savingMeta}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
                  trackerStatus === status
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {status}
              </button>
            ))}
          </div>
          {metaNotice && (
            <p className="text-xs font-semibold text-emerald-600 flex items-center gap-1">
              <CheckCircle2 className="h-3.5 w-3.5" /> {metaNotice}
            </p>
          )}
          {metaError && (
            <p className="text-xs font-semibold text-rose-600 flex items-center gap-1">
              <AlertTriangle className="h-3.5 w-3.5" /> {metaError}
            </p>
          )}
        </section>
      </div>

      {/* Card 1: Job Summary */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
        <h2 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
          <Briefcase className="h-4 w-4 text-blue-600" /> 1. Job Summary &amp; Requirements
        </h2>
        {job.description.trim().length < 60 && (
          <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-200">
            The source posting had a short or empty description, so this summary uses only the verified title and company without fabricating requirements.
          </div>
        )}
        {(job.description.trim().length >= 60 || job.required_skills.length > 0) && (
          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-3.5 space-y-2">
            {job.required_skills.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-bold text-slate-500 mr-1">Detected Skills:</span>
                {job.required_skills.map((sk) => (
                  <span
                    key={sk}
                    className="px-2 py-0.5 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                  >
                    {sk}
                  </span>
                ))}
              </div>
            )}
            {job.description.trim().length >= 60 && (
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-4">
                {job.description}
              </p>
            )}
          </div>
        )}
        {renderSectionState('Job Summary', kit && (
          <div className="space-y-4">
            {kit.summary.note && (
              <p className="text-xs font-semibold text-amber-700 dark:text-amber-300">{kit.summary.note}</p>
            )}
            <ul className="list-disc pl-5 space-y-1.5 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
              {kit.summary.bullets.map((b, i) => (
                <li key={i}>{b}</li>
              ))}
            </ul>
            <div className="grid sm:grid-cols-2 gap-4 pt-1">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                  Required Skills
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {kit.summary.requiredSkills.map((sk) => (
                    <span
                      key={sk}
                      className="px-2.5 py-1 rounded-full bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 text-xs font-semibold"
                    >
                      {sk}
                    </span>
                  ))}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                  Nice-to-Have Skills
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {kit.summary.niceToHaveSkills.length > 0 ? (
                    kit.summary.niceToHaveSkills.map((sk) => (
                      <span
                        key={sk}
                        className="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold"
                      >
                        {sk}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-slate-400">None explicitly listed</span>
                  )}
                </div>
              </div>
            </div>
          </div>
        ))}
      </section>

      {/* Card 2: Resume Match */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h2 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <FileText className="h-4 w-4 text-indigo-600" /> 2. Resume Match (Documents Vault)
          </h2>
          {primaryResume ? (
            <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-1 rounded-full">
              Resume: {primaryResume.name}
            </span>
          ) : (
            <Link
              href="/documents"
              className="px-3.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Upload className="h-3.5 w-3.5" /> Upload a resume
            </Link>
          )}
        </div>

        {!primaryResume && (
          <div className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 p-3.5 flex items-center justify-between flex-wrap gap-2 text-xs text-amber-800 dark:text-amber-200">
            <span>No resume found in your Documents Vault yet. Upload a primary resume for accurate scoring.</span>
            <Link href="/documents" className="font-bold underline">
              Go to Documents Vault
            </Link>
          </div>
        )}

        {renderSectionState('Resume Match', kit && (
          <div className="space-y-4">
            <div className="flex items-center gap-4">
              <div className="px-4 py-2 rounded-2xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 text-center">
                <div className="text-2xl font-black text-blue-700 dark:text-blue-300">
                  {Math.round(kit.resumeMatch.score)}%
                </div>
                <div className="text-[10px] font-bold uppercase text-blue-600 dark:text-blue-400">
                  Match Score
                </div>
              </div>
              <div className="flex-1 grid sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900">
                  <div className="text-xs font-bold text-emerald-700 dark:text-emerald-300 mb-1.5">
                    Matched Skills ({kit.resumeMatch.matchedSkills.length})
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {kit.resumeMatch.matchedSkills.length > 0 ? (
                      kit.resumeMatch.matchedSkills.map((s) => (
                        <span key={s} className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 text-[11px] font-semibold">
                          {s}
                        </span>
                      ))
                    ) : (
                      <span className="text-[11px] text-slate-500">None detected yet</span>
                    )}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-rose-50/60 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900">
                  <div className="text-xs font-bold text-rose-700 dark:text-rose-300 mb-1.5">
                    Missing Skills ({kit.resumeMatch.missingSkills.length})
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {kit.resumeMatch.missingSkills.map((s) => (
                      <span key={s} className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 text-[11px] font-semibold">
                        {s}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div>
              <div className="text-xs font-extrabold text-slate-800 dark:text-slate-200 mb-2">
                Top 5 Fixes for This Application
              </div>
              <ol className="list-decimal pl-5 space-y-1 text-xs text-slate-700 dark:text-slate-300">
                {kit.resumeMatch.top5Fixes.slice(0, 5).map((fix, i) => (
                  <li key={i}>{fix}</li>
                ))}
              </ol>
            </div>
          </div>
        ))}
      </section>

      {/* Card 3: Tailored Resume Bullets */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
        <h2 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-purple-600" /> 3. Tailored Resume Bullets (Grounded in Your Real Projects &amp; Experience)
        </h2>
        {renderSectionState('Tailored Resume Bullets', kit && (
          <ul className="space-y-2.5">
            {kit.tailoredBullets.map((bullet, idx) => (
              <li
                key={idx}
                className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-start justify-between gap-3 text-xs text-slate-800 dark:text-slate-200"
              >
                <span>{bullet}</span>
                <button
                  type="button"
                  onClick={() => handleCopy(bullet, `bullet-${idx}`)}
                  className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-bold shrink-0 inline-flex items-center gap-1"
                >
                  {copiedKey === `bullet-${idx}` ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                  {copiedKey === `bullet-${idx}` ? 'Copied' : 'Copy'}
                </button>
              </li>
            ))}
          </ul>
        ))}
      </section>

      {/* Card 4: Cover Letter Draft */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
            4. Cover Letter Draft (Editable)
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleCopy(coverLetter, 'cover')}
              disabled={!coverLetter}
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              {copiedKey === 'cover' ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedKey === 'cover' ? 'Copied' : 'Copy'}
            </button>
            <button
              type="button"
              onClick={handleDownloadCoverLetter}
              disabled={!coverLetter}
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" /> Download
            </button>
            <button
              type="button"
              onClick={() => persistPrepState({ coverLetter })}
              disabled={savingMeta || !coverLetter}
              className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold disabled:opacity-50"
            >
              Save Draft
            </button>
          </div>
        </div>

        {renderSectionState('Cover Letter Draft', (
          <textarea
            rows={7}
            value={coverLetter}
            onChange={(e) => setCoverLetter(e.target.value)}
            placeholder="Your tailored cover letter draft..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-3.5 text-xs text-slate-800 dark:text-slate-100 leading-relaxed focus:outline-none focus:border-blue-500"
          />
        ))}
      </section>

      {/* Card 5: Likely Interview Questions */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h2 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <Mic className="h-4 w-4 text-emerald-600" /> 5. Likely Interview Questions
          </h2>
          <button
            type="button"
            onClick={handlePracticeInterview}
            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Mic className="h-3.5 w-3.5" /> Practice this in Mock Interview
          </button>
        </div>

        {renderSectionState('Interview Questions', kit && (
          <div className="space-y-3">
            {kit.interviewQuestions.map((q, idx) => (
              <div
                key={idx}
                className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-1"
              >
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold">
                    {q.category}
                  </span>
                </div>
                <div className="text-xs font-bold text-slate-900 dark:text-white">{q.question}</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Tip: {q.focusTip}</div>
              </div>
            ))}
          </div>
        ))}
      </section>
    </div>
  );
}
