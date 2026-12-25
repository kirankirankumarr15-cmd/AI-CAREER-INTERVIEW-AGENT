'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useProfileStore } from '@/store/useProfileStore';
import {
  Briefcase,
  Sparkles,
  Search,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  Send,
  ShieldCheck,
  Loader2,
  MapPin,
  Bookmark,
  ArrowRight,
} from 'lucide-react';
import Link from 'next/link';
import { TopCompaniesCarousel } from '@/components/jobs/TopCompaniesCarousel';

interface JobItem {
  id: string;
  company: string;
  title: string;
  location: string;
  workMode: string;
  salary?: string;
  source: string;
  applyUrl: string;
  description: string;
  requiredSkills: string[];
  match?: {
    eligibilityStatus: string;
    matchCategory: string;
    skillsMatchPct: number;
    resumeMatchPct: number;
    relevanceScore: number;
    missingSkills: string[];
    matchedSkills: string[];
    explanation: string;
  };
}

function getSafeHttpUrl(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export default function JobsPage() {
  const router = useRouter();
  const { profile, skills, projects, experiences } = useProfileStore();
  const [jobs, setJobs] = useState<JobItem[]>([]);
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [agentRunning, setAgentRunning] = useState(false);
  const [instruction, setInstruction] = useState(
    'Find 30 fresher software developer jobs for me in Bangalore, Hyderabad, Pune or Remote and prepare matching applications.'
  );
  const [autonomyMode, setAutonomyMode] = useState<'assisted' | 'approval' | 'pre_authorised'>('approval');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('Software Developer');
  const [selectedCompany, setSelectedCompany] = useState<string | null>(null);
  const [selectedCompanyCareersUrl, setSelectedCompanyCareersUrl] = useState<string | null>(null);
  const [loadingCompany, setLoadingCompany] = useState<string | null>(null);
  const [companyTab, setCompanyTab] = useState<'all' | 'saved'>('all');
  const [savedCompanies, setSavedCompanies] = useState<string[]>([]);

  const studentPayload = {
    fullName: profile.fullName || 'Student',
    email: profile.email,
    college: profile.college,
    branch: profile.branch,
    cgpa: profile.cgpa,
    graduationYear: profile.graduationYear,
    skills: skills.map((s) => s.name),
    preferredLocations: profile.preferredLocations || ['Bangalore', 'Hyderabad', 'Pune', 'Remote'],
    targetRoles: profile.targetRoles || [profile.targetRole || 'Software Developer'],
    projectsCount: projects.length,
    internshipsCount: experiences.length,
    topProject: projects[0]?.title,
  };

  useEffect(() => {
    async function loadCached() {
      try {
        const res = await fetch('/api/jobs/discover', { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.jobs) && data.jobs.length > 0) {
            setJobs(data.jobs);
            setActiveJobId(data.jobs[0].id);
            return;
          }
        }
        await discoverJobs();
      } catch {}
    }
    loadCached();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function discoverJobs() {
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch('/api/jobs/discover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: searchQuery,
          locations: studentPayload.preferredLocations,
          maxResults: 40,
          student: studentPayload,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Discovery failed');
      setJobs(data.jobs || []);
      if (data.jobs?.[0]) setActiveJobId(data.jobs[0].id);
      const okSources = (data.sourcesChecked || []).filter((s: any) => s.status === 'ok').length;
      setNotice(`Discovered ${(data.jobs || []).length} real opportunities from ${okSources} permitted job feeds.`);
    } catch (e: any) {
      setError(e.message || 'Failed to discover jobs');
    } finally {
      setLoading(false);
    }
  }

  async function handleSelectCompany(companyName: string) {
    setSelectedCompany(companyName);
    setSelectedCompanyCareersUrl(null);
    setLoadingCompany(companyName);
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const targetRole = studentPayload.targetRoles[0] || searchQuery || 'Software Developer';
      const res = await fetch(
        `/api/jobs/company?company=${encodeURIComponent(companyName)}&role=${encodeURIComponent(targetRole)}`,
        { cache: 'no-store' }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Company job lookup failed');
      const companyMatches: JobItem[] = data.jobs || [];
      setSelectedCompanyCareersUrl(data.careersUrl || null);
      setJobs(companyMatches);
      setActiveJobId(companyMatches[0]?.id ?? null);
      if (companyMatches.length > 0) {
        setNotice(`Found ${companyMatches.length} live opening(s) for ${companyName}.`);
      }
    } catch (e: any) {
      setError(e.message || `Failed to fetch openings for ${companyName}`);
    } finally {
      setLoading(false);
      setLoadingCompany(null);
    }
  }

  async function runAgent() {
    if (!instruction.trim()) return;
    setAgentRunning(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch('/api/agent/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          instruction,
          autonomyMode,
          student: studentPayload,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Agent run failed');
      const matched = (data.topMatches || []).map((m: any) => ({ ...m.job, match: m.match }));
      if (matched.length > 0) {
        setJobs(matched);
        setActiveJobId(matched[0].id);
      }
      const r = data.report || {};
      setNotice(
        `Agent completed: discovered ${r.discoveredCount ?? 0} real jobs, ${r.eligibleCount ?? 0} eligible, prepared ${r.preparedCount ?? 0} applications in "${autonomyMode}" mode. View them in Applications.`
      );
    } catch (e: any) {
      setError(e.message || 'Agent run failed');
    } finally {
      setAgentRunning(false);
    }
  }

  async function prepareApplication(job: JobItem) {
    setError(null);
    setNotice(null);
    try {
      const res = await fetch('/api/applications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'prepare',
          jobId: job.id,
          company: job.company,
          jobTitle: job.title,
          applyUrl: job.applyUrl,
          status: autonomyMode === 'assisted' ? 'Prepared' : 'Awaiting Approval',
          autonomyMode,
          notes: job.match?.explanation || `Prepared from ${job.source}`,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to prepare application');
      setNotice(
        data.duplicate
          ? `Application for ${job.company} (${job.title}) is already in your Applications tracker.`
          : `Prepared application for ${job.company} — ${job.title}. Opening preparation kit...`
      );
      try {
        sessionStorage.setItem(`prepare_job_${job.id}`, JSON.stringify(job));
      } catch {
        // Ignore storage errors
      }
      router.push(`/applications/prepare/${encodeURIComponent(job.id)}`);
    } catch (e: any) {
      setError(e.message);
    }
  }

  const activeJob = jobs.find((j) => j.id === activeJobId) || jobs[0] || null;

  return (
    <div className="space-y-6 pb-16 animate-fade-in-up max-w-7xl mx-auto font-sans">
      <div className="border-b border-slate-200 pb-5 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Autonomous Job Discovery &amp; Matching</h1>
          <p className="text-[13px] text-slate-500 font-medium mt-1">
            Real job feeds (Greenhouse, Lever, Remotive, Arbeitnow) calibrated against your verified profile
          </p>
        </div>
        <Link
          href="/applications"
          className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 inline-flex items-center gap-1.5"
        >
          <ShieldCheck className="h-4 w-4" /> Open Applications Tracker
        </Link>
      </div>

      {/* Natural Language Autonomous Agent Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <span className="text-xs font-extrabold text-blue-600 uppercase tracking-wider flex items-center gap-1.5">
            <Sparkles className="h-4 w-4" /> Autonomous Placement Agent
          </span>
          <select
            value={autonomyMode}
            onChange={(e) => setAutonomyMode(e.target.value as any)}
            className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700"
          >
            <option value="assisted">Mode 1: Assisted (Prepare Only)</option>
            <option value="approval">Mode 2: Approval Required</option>
            <option value="pre_authorised">Mode 3: Pre-Authorised Rules</option>
          </select>
        </div>
        <div className="flex flex-col md:flex-row gap-3">
          <input
            value={instruction}
            onChange={(e) => setInstruction(e.target.value)}
            placeholder="Describe what jobs to find and prepare..."
            className="flex-1 rounded-xl border border-slate-200 px-4 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <button
            onClick={runAgent}
            disabled={agentRunning}
            className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-50 shrink-0"
          >
            {agentRunning ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            {agentRunning ? 'Agent Working...' : 'Run AI Placement Agent'}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter role keywords..."
            className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs text-slate-700"
          />
          <button
            onClick={discoverJobs}
            disabled={loading}
            className="px-4 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
          >
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
            {loading ? 'Fetching Live Jobs...' : 'Discover Live Jobs'}
          </button>
        </div>
      </div>

      {/* Top Companies Hiring Carousel (always visible) */}
      <TopCompaniesCarousel
        selectedCompany={selectedCompany}
        loadingCompany={loadingCompany}
        onSelectCompany={handleSelectCompany}
      />

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" /> {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-700 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" /> {notice}
        </div>
      )}

      {loading ? (
        <div className="grid lg:grid-cols-12 gap-6 animate-pulse">
          <div className="lg:col-span-5 space-y-2.5">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-24 rounded-2xl bg-slate-200/70 dark:bg-slate-800/70" />
            ))}
          </div>
          <div className="lg:col-span-7 h-72 rounded-2xl bg-slate-200/70 dark:bg-slate-800/70" />
        </div>
      ) : jobs.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center space-y-3">
          <Briefcase className="h-8 w-8 text-slate-400 mx-auto" />
          <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
            {selectedCompany
              ? `No openings found for ${selectedCompany} right now`
              : 'No live jobs loaded yet'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            {selectedCompany
              ? 'Try another company from the carousel above, or open their official careers page directly.'
              : 'Click "Discover Live Jobs" or "Run AI Placement Agent" above to fetch real opportunities from Greenhouse, Lever, Remotive, and Arbeitnow and match them against your verified profile.'}
          </p>
          {selectedCompany && selectedCompanyCareersUrl && (
            <a
              href={selectedCompanyCareersUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
            >
              Open {selectedCompany} careers page <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {/* All companies / Saved tabs + 3-column company card grid */}
          {(() => {
            const companyMap = jobs.reduce((map, job) => {
              const key = job.company || 'Company';
              if (!map.has(key)) {
                map.set(key, {
                  company: key,
                  firstJobId: job.id,
                  count: 0,
                  location: job.location,
                  source: job.source,
                });
              }
              map.get(key)!.count += 1;
              return map;
            }, new Map<string, { company: string; firstJobId: string; count: number; location: string; source: string }>());
            const allCompanies = Array.from(companyMap.values());
            const visibleCompanies =
              companyTab === 'saved'
                ? allCompanies.filter((c) => savedCompanies.includes(c.company))
                : allCompanies;

            return (
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-slate-200">
                  <div className="flex items-center gap-6">
                    <button
                      type="button"
                      onClick={() => setCompanyTab('all')}
                      className={`pb-2.5 text-sm font-bold border-b-2 transition-colors ${
                        companyTab === 'all'
                          ? 'border-blue-600 text-blue-600'
                          : 'border-transparent text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      All companies
                    </button>
                    <button
                      type="button"
                      onClick={() => setCompanyTab('saved')}
                      className={`pb-2.5 text-sm font-bold border-b-2 transition-colors ${
                        companyTab === 'saved'
                          ? 'border-blue-600 text-blue-600'
                          : 'border-transparent text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      Saved ({savedCompanies.length})
                    </button>
                  </div>
                  <span className="text-xs font-medium text-slate-400 pb-2">
                    {visibleCompanies.length} {visibleCompanies.length === 1 ? 'company' : 'companies'}
                  </span>
                </div>

                {visibleCompanies.length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center text-xs text-slate-500">
                    No saved companies yet. Click the bookmark icon on any company card to save it.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {visibleCompanies.slice(0, 9).map((c) => {
                      const isSaved = savedCompanies.includes(c.company);
                      return (
                        <div
                          key={c.company}
                          onClick={() => {
                            setActiveJobId(c.firstJobId);
                            document.getElementById('job-details-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                          }}
                          className="bg-white border border-slate-200 rounded-2xl hover:shadow-md transition-shadow cursor-pointer overflow-hidden flex flex-col"
                        >
                          <div className="relative h-24 flex items-center justify-center p-4">
                            <button
                              type="button"
                              aria-label={isSaved ? 'Remove bookmark' : 'Save company'}
                              onClick={(e) => {
                                e.stopPropagation();
                                setSavedCompanies((prev) =>
                                  prev.includes(c.company)
                                    ? prev.filter((name) => name !== c.company)
                                    : [...prev, c.company]
                                );
                              }}
                              className={`absolute top-3 right-3 p-1.5 rounded-lg transition-colors ${
                                isSaved ? 'text-blue-600 bg-blue-50' : 'text-slate-400 hover:text-slate-600'
                              }`}
                            >
                              <Bookmark className="h-4 w-4" fill={isSaved ? 'currentColor' : 'none'} />
                            </button>
                            {(() => {
                              const slug = c.company
                                .toLowerCase()
                                .replace(/\b(inc|llc|gmbh|ltd|corp|co|technologies|digital|international|solutions)\b\.?/g, '')
                                .replace(/[^a-z0-9]/g, '');
                              const logoUrl = slug ? `https://logo.clearbit.com/${slug}.com` : '';
                              return (
                                <>
                                  {logoUrl && (
                                    <img
                                      src={logoUrl}
                                      alt={c.company}
                                      className="h-11 max-w-[130px] object-contain"
                                      onError={(e) => {
                                        e.currentTarget.style.display = 'none';
                                        const fallback = e.currentTarget.nextElementSibling as HTMLElement | null;
                                        if (fallback) fallback.classList.remove('hidden');
                                      }}
                                    />
                                  )}
                                  <div
                                    className={`${logoUrl ? 'hidden' : ''} w-12 h-12 rounded-xl bg-blue-600 text-white font-black text-base flex items-center justify-center shadow-sm`}
                                  >
                                    {c.company.slice(0, 2).toUpperCase()}
                                  </div>
                                </>
                              );
                            })()}
                          </div>
                          <div className="border-t border-slate-100 px-4 py-3 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-sm font-bold text-slate-900 truncate">{c.company}</div>
                              <div className="text-xs text-slate-400 truncate mt-0.5">
                                {c.count} {c.count === 1 ? 'role' : 'roles'} · {c.location} · {c.source}
                              </div>
                            </div>
                            <ArrowRight className="h-4 w-4 text-blue-600 shrink-0" />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()}

        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 space-y-2.5 max-h-[680px] overflow-auto pr-1">
            {jobs.map((job) => (
              <button
                key={job.id}
                onClick={() => setActiveJobId(job.id)}
                className={`w-full text-left p-4 rounded-2xl border transition-all ${
                  activeJob?.id === job.id
                    ? 'bg-blue-50/70 border-blue-400 shadow-sm'
                    : 'bg-white border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-blue-600">{job.company}</div>
                    <div className="text-sm font-extrabold text-slate-900 truncate">{job.title}</div>
                  </div>
                  {job.match && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 shrink-0">
                      {job.match.relevanceScore}%
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 text-[11px] text-slate-500 mt-1.5">
                  <MapPin className="h-3 w-3 shrink-0" />
                  <span className="truncate">{job.location}</span>
                  <span>•</span>
                  <span className="truncate">{job.source}</span>
                </div>
              </button>
            ))}
          </div>

          {activeJob && (
            <div id="job-details-panel" className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5 h-fit">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <div className="text-xs font-extrabold text-blue-600 uppercase">{activeJob.company}</div>
                  <h2 className="text-xl font-black text-slate-900">{activeJob.title}</h2>
                  <p className="text-xs text-slate-500 mt-1">
                    {activeJob.location} • {activeJob.workMode} • Source: {activeJob.source}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 shrink-0">
                  <button
                    onClick={() => prepareApplication(activeJob)}
                    className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5"
                  >
                    <Send className="h-3.5 w-3.5" /> Prepare Application
                  </button>
                  {activeJob.applyUrl && (
                    <button
                      onClick={async () => {
                        await prepareApplication(activeJob);
                        window.open(activeJob.applyUrl, '_blank', 'noopener,noreferrer');
                      }}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5"
                    >
                      <ExternalLink className="h-3.5 w-3.5" /> Apply Now
                    </button>
                  )}
                  {(() => {
                    const safeUrl = getSafeHttpUrl(
                      activeJob.applyUrl ||
                        (activeJob as unknown as Record<string, string | undefined>).applicationUrl ||
                        (activeJob as unknown as Record<string, string | undefined>).job_apply_link ||
                        (activeJob as unknown as Record<string, string | undefined>).url
                    );
                    if (!safeUrl) {
                      return (
                        <button
                          type="button"
                          disabled
                          title="Application link unavailable"
                          className="px-3.5 py-2 rounded-xl border border-slate-200 text-slate-400 bg-slate-50 text-xs font-bold flex items-center gap-1.5 cursor-not-allowed"
                        >
                          Application link unavailable
                        </button>
                      );
                    }
                    return (
                      <a
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3.5 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-bold flex items-center gap-1.5"
                      >
                        Official Link <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    );
                  })()}
                </div>
              </div>

              {activeJob.match && (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-slate-800">
                      Eligibility: {activeJob.match.eligibilityStatus} ({activeJob.match.matchCategory})
                    </span>
                    <span className="text-blue-700">Skills Match: {activeJob.match.skillsMatchPct}%</span>
                  </div>
                  <p className="text-xs text-slate-600">{activeJob.match.explanation}</p>
                  {activeJob.match.missingSkills.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {activeJob.match.missingSkills.map((ms) => (
                        <span key={ms} className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                          Missing: {ms}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">Detected Skills</h3>
                <div className="flex flex-wrap gap-1.5">
                  {(activeJob.requiredSkills || []).length > 0 ? (
                    (activeJob.requiredSkills || []).map((sk) => (
                      <span key={sk} className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold">
                        {sk}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-slate-400">See full description below</span>
                  )}
                </div>
              </div>

              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">Job Description</h3>
                <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line max-h-72 overflow-auto">
                  {activeJob.description}
                </p>
              </div>
            </div>
          )}
        </div>
        </div>
      )}
    </div>
  );
}
