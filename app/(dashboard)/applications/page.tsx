'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { prepareAndOpenJob } from '@/lib/jobs/prepareNavigation';
import { useProfileStore } from '@/store/useProfileStore';
import { AuditTrailCard } from '@/components/applications/AuditTrailCard';
import {
  CheckCircle2,
  ShieldCheck,
  ExternalLink,
  FileText,
  X,
  Plus,
  Settings2,
  RotateCcw,
  AlertTriangle,
  Sparkles,
} from 'lucide-react';

const ALL_STATUSES = [
  'Discovered',
  'Analysed',
  'Eligible',
  'Recommended',
  'Prepared',
  'Awaiting Approval',
  'Submitted',
  'Submission Failed',
  'Under Review',
  'Assessment Received',
  'Interview Scheduled',
  'Rejected',
  'Selected',
  'Offer Received',
] as const;

export default function ApplicationsPage() {
  const router = useRouter();
  const { profile, skills, updateProfile } = useProfileStore();
  const [hideSenior, setHideSenior] = useState(true);
  const [locationFilter, setLocationFilter] = useState<'all' | 'india' | 'remote'>('all');
  const [preparingJobId, setPreparingJobId] = useState<string | null>(null);
  const busyJobRef = useRef<Set<string>>(new Set());
  const [auditRefreshToken, setAuditRefreshToken] = useState(0);
  const [fewMatches, setFewMatches] = useState(false);
  const [nearbyRoles, setNearbyRoles] = useState<string[]>([]);
  const [jobsError, setJobsError] = useState<string | null>(null);
  const [jobsLoading, setJobsLoading] = useState(true);
  const [showAllCompaniesModal, setShowAllCompaniesModal] = useState(false);
  const [companySearch, setCompanySearch] = useState('');
  const [companySort, setCompanySort] = useState<'roles' | 'az'>('roles');
  const [selectedCompanyFilter, setSelectedCompanyFilter] = useState<string | null>(null);
  const [applications, setApplications] = useState<any[]>([]);
  const [liveJobs, setLiveJobs] = useState<any[]>([]);
  const [rules, setRules] = useState<any>({
    autonomyMode: 'approval',
    maxApplications: 25,
    allowedRoles: ['Software Developer'],
    preferredCities: ['Bangalore', 'Hyderabad', 'Pune', 'Remote'],
    minMatchScore: 70,
  });
  const [loading, setLoading] = useState(true);
  const [selectedApp, setSelectedApp] = useState<any | null>(null);
  const [approvedCheckbox, setApprovedCheckbox] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [newCompany, setNewCompany] = useState('');
  const [newRole, setNewRole] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const activeRole = (profile.targetRole || 'Software Developer (SDE)').trim();

  const loadJobsForRole = useCallback(
    async (roleQuery: string, forceDiscover = false) => {
      setJobsLoading(true);
      setJobsError(null);
      try {
        const params = new URLSearchParams({
          targetRole: roleQuery,
          locationFilter,
          hideSenior: String(hideSenior),
        });
        const cachedRes = await fetch(`/api/jobs/discover?${params.toString()}`, {
          cache: 'no-store',
        });
        const cachedData = await cachedRes.json().catch(() => ({}));
        const cachedJobs = Array.isArray(cachedData.jobs) ? cachedData.jobs : [];

        const cacheRoleKey = `careerpilot_jobs_role_${roleQuery.toLowerCase()}`;
        const lastFetched = Number(localStorage.getItem(cacheRoleKey) || '0');
        const isStale = Date.now() - lastFetched > 30 * 60 * 1000;

        if (!forceDiscover && cachedJobs.length > 0 && !isStale) {
          setLiveJobs(cachedJobs.slice(0, 24));
          setFewMatches(Boolean(cachedData.fewMatches));
          setNearbyRoles(Array.isArray(cachedData.nearbyRoles) ? cachedData.nearbyRoles : []);
          for (const j of cachedJobs.slice(0, 6)) {
            router.prefetch(`/applications/prepare/${encodeURIComponent(j.id)}`);
          }
          return;
        }

        const discoverRes = await fetch('/api/jobs/discover', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            targetRole: roleQuery,
            query: roleQuery,
            locationFilter,
            hideSenior,
            maxResults: 80,
            student: {
              fullName: profile.fullName,
              skills: skills.map((s) => s.name),
              preferredLocations: profile.preferredLocations,
              targetRoles: [roleQuery],
            },
          }),
        });
        const dData = await discoverRes.json().catch(() => ({}));
        if (!discoverRes.ok) {
          throw new Error(dData.error || 'Could not load relevant jobs.');
        }

        const freshJobs = Array.isArray(dData.jobs) ? dData.jobs : [];
        setLiveJobs(freshJobs.slice(0, 24));
        setFewMatches(Boolean(dData.fewMatches));
        setNearbyRoles(Array.isArray(dData.nearbyRoles) ? dData.nearbyRoles : []);
        localStorage.setItem(cacheRoleKey, String(Date.now()));
        for (const j of freshJobs.slice(0, 6)) {
          router.prefetch(`/applications/prepare/${encodeURIComponent(j.id)}`);
        }
      } catch (err: unknown) {
        setJobsError(err instanceof Error ? err.message : 'Could not load relevant jobs.');
      } finally {
        setJobsLoading(false);
      }
    },
    [hideSenior, locationFilter, profile.fullName, profile.preferredLocations, router, skills]
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const appRes = await fetch('/api/applications', { cache: 'no-store' });
      if (appRes.ok) {
        const data = await appRes.json();
        setApplications(data.applications || []);
        if (data.automationRules) setRules(data.automationRules);
        setAuditRefreshToken((t) => t + 1);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    void loadJobsForRole(activeRole, false);
  }, [activeRole, loadJobsForRole]);

  async function updateStatus(id: string, status: string) {
    const res = await fetch('/api/applications', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status }),
    });
    if (res.ok) {
      setNotice(`Application status updated to "${status}".`);
      await load();
    }
  }

  async function approveAndMarkSubmitted() {
    if (!selectedApp || !approvedCheckbox) return;
    await updateStatus(selectedApp.id, 'Submitted');
    setSelectedApp(null);
    setApprovedCheckbox(false);
  }

  async function saveRules() {
    const res = await fetch('/api/applications', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'save_rules', rules }),
    });
    if (res.ok) {
      setNotice('Autonomy & human-approval rules saved.');
      await load();
    }
  }

  async function addManualApplication(e: React.FormEvent) {
    e.preventDefault();
    if (!newCompany.trim() || !newRole.trim()) return;
    const res = await fetch('/api/applications', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'prepare',
        company: newCompany.trim(),
        jobTitle: newRole.trim(),
        applyUrl: newUrl.trim(),
        status: 'Prepared',
        autonomyMode: rules.autonomyMode,
      }),
    });
    if (res.ok) {
      setNewCompany('');
      setNewRole('');
      setNewUrl('');
      setShowAddModal(false);
      await load();
    }
  }

  return (
    <div className="space-y-6 pb-16 animate-fade-in-up max-w-7xl mx-auto font-sans">
      <div className="border-b border-slate-200 pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Application Tracking &amp; Approvals</h1>
          <p className="text-[13px] text-slate-500 font-medium mt-1">
            Persistent application lifecycle tracker, autonomy controls, cover letters, and audit trail
          </p>
        </div>
        <button
          onClick={() => setShowAddModal(true)}
          className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
        >
          <Plus className="h-4 w-4" /> Add Application
        </button>
      </div>

      {/* Autonomy Controls */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
            <Settings2 className="h-4 w-4 text-blue-600" /> Autonomy &amp; Human Approval Controls
          </h2>
          <button
            onClick={saveRules}
            className="px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
          >
            Save Rules
          </button>
        </div>
        <div className="grid sm:grid-cols-3 gap-3 text-xs">
          <div>
            <label className="block text-slate-500 font-semibold mb-1">Autonomy Mode</label>
            <select
              value={rules.autonomyMode}
              onChange={(e) => setRules({ ...rules, autonomyMode: e.target.value })}
              className="w-full rounded-xl border border-slate-200 p-2.5 font-semibold"
            >
              <option value="assisted">Assisted Mode (Prepare Only)</option>
              <option value="approval">Approval Mode (Explicit Sign-off)</option>
              <option value="pre_authorised">Pre-Authorised Automation Rules</option>
            </select>
          </div>
          <div>
            <label className="block text-slate-500 font-semibold mb-1">Max Applications Per Run</label>
            <input
              type="number"
              min={1}
              max={100}
              value={rules.maxApplications}
              onChange={(e) => setRules({ ...rules, maxApplications: Number(e.target.value) || 25 })}
              className="w-full rounded-xl border border-slate-200 p-2.5"
            />
          </div>
          <div>
            <label className="block text-slate-500 font-semibold mb-1">Minimum Match Score (%)</label>
            <input
              type="number"
              min={0}
              max={100}
              value={rules.minMatchScore}
              onChange={(e) => setRules({ ...rules, minMatchScore: Number(e.target.value) || 70 })}
              className="w-full rounded-xl border border-slate-200 p-2.5"
            />
          </div>
        </div>
      </div>

      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-700 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4" /> {notice}
        </div>
      )}

      {/* Applications List */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
        <h2 className="text-sm font-bold text-slate-900">Tracked Applications ({applications.length})</h2>
        {loading ? (
          <p className="text-xs text-slate-500">Loading applications...</p>
        ) : applications.length === 0 ? (
          <p className="text-xs text-slate-500">
            No applications yet. Discover jobs or run the AI Placement Agent on the Job Matching page.
          </p>
        ) : (
          <div className="space-y-3">
            {applications.map((app) => (
              <div key={app.id} className="border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-extrabold text-slate-900 text-sm">{app.company}</span>
                    <span className="text-xs font-semibold text-slate-600">— {app.job_title}</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                      {app.status}
                    </span>
                  </div>
                  {app.notes && <p className="text-xs text-slate-500">{app.notes}</p>}
                  {app.next_action && <p className="text-[11px] text-amber-700 font-medium">Next: {app.next_action}</p>}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <select
                    value={app.status}
                    onChange={(e) => updateStatus(app.id, e.target.value)}
                    className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700"
                  >
                    {ALL_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>

                  {(app.status === 'Prepared' || app.status === 'Awaiting Approval') && (
                    <button
                      onClick={() => {
                        setSelectedApp(app);
                        setApprovedCheckbox(false);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" /> Review &amp; Approve
                    </button>
                  )}

                  {app.apply_url && /^https?:\/\//i.test(app.apply_url) && (
                    <a
                      href={app.apply_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-bold inline-flex items-center gap-1"
                    >
                      Apply URL <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Featured Companies Carousel (Naukri-style, from live discovered jobs) */}
      {liveJobs.length > 0 && (
        <div className="space-y-4">
          <div className="relative">
            <div
              id="featured-companies-strip"
              className="flex gap-4 overflow-x-auto pb-2 scroll-smooth"
            >
              {Array.from(
                liveJobs.reduce((map, job) => {
                  const key = job.company || 'Company';
                  if (!map.has(key)) map.set(key, { company: key, count: 0, sampleRole: job.title, applyUrl: job.applyUrl });
                  map.get(key).count += 1;
                  return map;
                }, new Map<string, any>()).values()
              )
                .slice(0, 10)
                .map((c: any) => (
                  <div
                    key={c.company}
                    className="min-w-[215px] max-w-[215px] bg-white border border-slate-200 rounded-2xl p-5 flex flex-col items-center text-center justify-between gap-3 shrink-0 shadow-sm hover:shadow-md transition-shadow"
                  >
                    {(() => {
                      const slug = c.company
                        .toLowerCase()
                        .replace(/\b(inc|llc|gmbh|ltd|corp|co|technologies|digital|international|solutions)\b\.?/g, '')
                        .replace(/[^a-z0-9]/g, '');
                      const logoUrl = slug ? `https://logo.clearbit.com/${slug}.com` : '';
                      return (
                        <div className="h-11 flex items-center justify-center">
                          {logoUrl && (
                            <img
                              src={logoUrl}
                              alt={c.company}
                              className="h-10 max-w-[120px] object-contain"
                              onError={(e) => {
                                e.currentTarget.style.display = 'none';
                                const fallback = e.currentTarget.nextElementSibling as HTMLElement | null;
                                if (fallback) fallback.classList.remove('hidden');
                              }}
                            />
                          )}
                          <div
                            className={`${logoUrl ? 'hidden' : ''} w-11 h-11 rounded-xl bg-blue-600 text-white font-black text-sm flex items-center justify-center shadow-sm`}
                          >
                            {c.company.slice(0, 2).toUpperCase()}
                          </div>
                        </div>
                      );
                    })()}
                    <div className="w-full rounded-xl bg-orange-50/70 px-3 py-2.5">
                      <div className="text-sm font-bold text-slate-900 truncate">{c.company}</div>
                      <div className="text-[11px] text-slate-500 font-medium mt-0.5 flex items-center justify-center gap-1">
                        <span className="text-amber-400">★</span>
                        <span>{c.count} live {c.count === 1 ? 'role' : 'roles'}</span>
                      </div>
                    </div>
                    <p className="text-xs text-slate-600 line-clamp-2 min-h-[2rem]">{c.sampleRole}</p>
                    <a
                      href={c.applyUrl || '/jobs'}
                      target={c.applyUrl ? '_blank' : undefined}
                      rel={c.applyUrl ? 'noreferrer' : undefined}
                      className="px-5 py-2 rounded-full bg-blue-50 hover:bg-blue-100 text-blue-600 text-xs font-bold transition-colors"
                    >
                      View jobs
                    </a>
                  </div>
                ))}
            </div>
            <button
              type="button"
              aria-label="Scroll companies right"
              onClick={() => {
                const el = document.getElementById('featured-companies-strip');
                if (el) el.scrollBy({ left: 260, behavior: 'smooth' });
              }}
              className="hidden md:flex items-center justify-center w-9 h-9 rounded-full bg-white border border-slate-200 shadow-md text-slate-600 hover:text-slate-900 absolute right-1 top-1/2 -translate-y-1/2"
            >
              ›
            </button>
          </div>
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => setShowAllCompaniesModal(true)}
              className="px-6 py-2 rounded-full border border-blue-500 text-blue-600 hover:bg-blue-50 text-xs font-bold transition-colors"
            >
              View all companies
            </button>
          </div>
        </div>
      )}

      {/* Live Job Applications Ready to Apply */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Live Job Opportunities ({liveJobs.length}) — {activeRole}
            </h2>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Filtered by your Target Role keywords, last 60 days, and verified application URLs
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={locationFilter}
              onChange={(e) => setLocationFilter(e.target.value as 'all' | 'india' | 'remote')}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 font-semibold text-slate-700"
              aria-label="Location filter"
            >
              <option value="all">All Locations (India &amp; Remote preferred)</option>
              <option value="india">India Only</option>
              <option value="remote">Remote Friendly</option>
            </select>
            <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-700 font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={hideSenior}
                onChange={(e) => setHideSenior(e.target.checked)}
              />
              Hide Senior
            </label>
            <button
              type="button"
              onClick={() => void loadJobsForRole(activeRole, true)}
              disabled={jobsLoading}
              className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold inline-flex items-center gap-1 disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Refresh
            </button>
          </div>
        </div>

        {jobsError && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5">
              <AlertTriangle className="h-4 w-4 shrink-0" /> {jobsError}
            </span>
            <button
              type="button"
              onClick={() => void loadJobsForRole(activeRole, true)}
              className="px-3 py-1 rounded-lg bg-rose-600 text-white font-bold"
            >
              Retry
            </button>
          </div>
        )}

        {!jobsLoading && fewMatches && (
          <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-3.5 space-y-2">
            <div className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
              <Sparkles className="h-4 w-4 text-amber-600" />
              Fewer than 3 live jobs matched &ldquo;{activeRole}&rdquo; across connected feeds right now. Showing only genuine matches — try a nearby role:
            </div>
            {nearbyRoles.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {nearbyRoles.map((nr) => (
                  <button
                    key={nr}
                    type="button"
                    onClick={() => void updateProfile({ targetRole: nr })}
                    className="px-3 py-1 rounded-full bg-white border border-amber-300 hover:bg-amber-100 text-amber-900 text-xs font-bold transition-colors"
                  >
                    Switch to {nr}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {jobsLoading ? (
          <div className="grid md:grid-cols-2 gap-3">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-28 rounded-xl bg-slate-100 animate-pulse" />
            ))}
          </div>
        ) : liveJobs.length === 0 ? (
          <p className="text-xs text-slate-500 py-4">
            No matching openings found for {activeRole} right now. Try switching to one of the nearby roles above or clearing filters.
          </p>
        ) : (
          <div className="grid md:grid-cols-2 gap-3">
            {liveJobs
              .filter((j) => !selectedCompanyFilter || j.company === selectedCompanyFilter)
              .map((job) => {
                const postedLabel = job.postedAt
                  ? (() => {
                      const days = Math.max(
                        0,
                        Math.floor((Date.now() - Date.parse(job.postedAt)) / (24 * 60 * 60 * 1000))
                      );
                      return Number.isFinite(days)
                        ? days === 0
                          ? 'Today'
                          : days === 1
                          ? '1d ago'
                          : `${days}d ago`
                        : 'Recent';
                    })()
                  : 'Recent';

                return (
                  <div key={job.id} className="border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-3">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-blue-600">{job.company}</span>
                        {job.relevanceBadge && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold">
                            {job.relevanceBadge} ({job.relevanceScore}%)
                          </span>
                        )}
                      </div>
                      <div className="text-sm font-extrabold text-slate-900">{job.title}</div>
                      <div className="text-[11px] text-slate-500">
                        {job.location} • {job.source} • Posted {postedLabel}
                      </div>
                      {(job.whyMatches || job.matchReason) && (
                        <div className="text-[11px] text-slate-600 bg-slate-50 rounded-lg px-2.5 py-1.5">
                          Why it matches: {job.whyMatches || job.matchReason}
                        </div>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={preparingJobId === job.id}
                        onMouseEnter={() => router.prefetch(`/applications/prepare/${encodeURIComponent(job.id)}`)}
                        onFocus={() => router.prefetch(`/applications/prepare/${encodeURIComponent(job.id)}`)}
                        onClick={() => {
                          if (busyJobRef.current.has(`prep:${job.id}`)) return;
                          busyJobRef.current.add(`prep:${job.id}`);
                          setPreparingJobId(job.id);
                          void prepareAndOpenJob({
                            job,
                            router,
                            autonomyMode: rules.autonomyMode,
                            status: 'Awaiting Approval',
                            onError: (msg) => setNotice(msg),
                          });
                        }}
                        className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-bold"
                      >
                        {preparingJobId === job.id ? 'Opening...' : 'Prepare'}
                      </button>
                      {job.applyUrl && /^https?:\/\//i.test(job.applyUrl) && (
                        <a
                          href={job.applyUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={async () => {
                            if (busyJobRef.current.has(`apply:${job.id}`)) return;
                            busyJobRef.current.add(`apply:${job.id}`);
                            try {
                              await fetch('/api/applications', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({
                                  action: 'prepare',
                                  jobId: job.id,
                                  company: job.company,
                                  jobTitle: job.title,
                                  applyUrl: job.applyUrl,
                                  source: job.source || 'Apply for Jobs',
                                  idempotencyKey: `apply:${job.id}`,
                                  status: 'Prepared',
                                  autonomyMode: rules.autonomyMode,
                                  notes: job.whyMatches || job.matchReason || 'Opened official apply URL',
                                }),
                              });
                              await load();
                            } catch {
                              // non-blocking
                            } finally {
                              setTimeout(() => busyJobRef.current.delete(`apply:${job.id}`), 1500);
                            }
                          }}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1"
                        >
                          Apply Now <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
          </div>
        )}
      </div>

      {/* Agent & Application Audit Trail Timeline */}
      <AuditTrailCard
        refreshToken={auditRefreshToken}
        onViewApplication={(appId) => {
          const match = applications.find((a) => a.id === appId);
          if (match) {
            setSelectedApp(match);
            setApprovedCheckbox(false);
          }
        }}
      />

      {/* Approval Modal */}
      {selectedApp && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900">
                Approve Application: {selectedApp.company} — {selectedApp.job_title}
              </h3>
              <button onClick={() => setSelectedApp(null)} className="p-1.5 rounded-lg hover:bg-slate-100">
                <X className="h-4 w-4" />
              </button>
            </div>
            {selectedApp.cover_letter && (
              <div className="space-y-1">
                <div className="text-xs font-bold text-slate-600 flex items-center gap-1">
                  <FileText className="h-3.5 w-3.5" /> Tailored Cover Letter
                </div>
                <pre className="whitespace-pre-wrap text-xs bg-slate-50 border border-slate-200 rounded-xl p-3 max-h-48 overflow-auto font-sans text-slate-700">
                  {selectedApp.cover_letter}
                </pre>
              </div>
            )}
            <label className="flex items-start gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={approvedCheckbox}
                onChange={(e) => setApprovedCheckbox(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                I confirm my verified profile information is accurate and I have submitted or authorise tracking this application as Submitted.
              </span>
            </label>
            <div className="flex justify-end gap-2">
              <button onClick={() => setSelectedApp(null)} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold">
                Cancel
              </button>
              <button
                disabled={!approvedCheckbox}
                onClick={approveAndMarkSubmitted}
                className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold disabled:opacity-40"
              >
                Confirm Submitted
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Manual Application Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={addManualApplication} className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900">Add Tracked Application</h3>
              <button type="button" onClick={() => setShowAddModal(false)} className="p-1.5 rounded-lg hover:bg-slate-100">
                <X className="h-4 w-4" />
              </button>
            </div>
            <input
              required
              value={newCompany}
              onChange={(e) => setNewCompany(e.target.value)}
              placeholder="Company name"
              className="w-full rounded-xl border border-slate-200 p-3 text-sm"
            />
            <input
              required
              value={newRole}
              onChange={(e) => setNewRole(e.target.value)}
              placeholder="Job title"
              className="w-full rounded-xl border border-slate-200 p-3 text-sm"
            />
            <input
              value={newUrl}
              onChange={(e) => setNewUrl(e.target.value)}
              placeholder="Official Application URL (optional)"
              className="w-full rounded-xl border border-slate-200 p-3 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowAddModal(false)} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold">
                Save Application
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Company Directory Modal (inside dashboard layout) */}
      {showAllCompaniesModal && (() => {
        const grouped = (Array.from(
          liveJobs.reduce((map: Map<string, { company: string; roles: string[] }>, job: any) => {
            const key = job.company || 'Company';
            if (!map.has(key)) map.set(key, { company: key, roles: [] });
            map.get(key)!.roles.push(job.title || 'Role');
            return map;
          }, new Map<string, { company: string; roles: string[] }>()).values()
        ) as Array<{ company: string; roles: string[] }>)
          .filter((c) => c.company.toLowerCase().includes(companySearch.toLowerCase()))
          .sort((a, b) =>
            companySort === 'roles' ? b.roles.length - a.roles.length : a.company.localeCompare(b.company)
          );

        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="All Hiring Companies"
            className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setShowAllCompaniesModal(false)}
          >
            <div
              className="bg-white border border-slate-200 rounded-2xl max-w-4xl w-full max-h-[85vh] flex flex-col shadow-xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    All Hiring Companies ({grouped.length})
                  </h3>
                  <p className="text-xs text-slate-500">Pick a company to filter live opportunities</p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAllCompaniesModal(false)}
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
                  aria-label="Close company directory"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="px-6 py-3 border-b border-slate-100 flex flex-wrap gap-3">
                <input
                  value={companySearch}
                  onChange={(e) => setCompanySearch(e.target.value)}
                  placeholder="Search companies..."
                  className="flex-1 min-w-[200px] rounded-xl border border-slate-200 px-3 py-1.5 text-xs text-slate-800"
                />
                <select
                  value={companySort}
                  onChange={(e) => setCompanySort(e.target.value as 'roles' | 'az')}
                  className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700"
                >
                  <option value="roles">Most roles first</option>
                  <option value="az">A–Z</option>
                </select>
              </div>
              <div className="p-6 overflow-y-auto grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {grouped.length === 0 ? (
                  <p className="col-span-full text-center text-xs text-slate-500 py-8">
                    No companies match your search.
                  </p>
                ) : (
                  grouped.map((c) => (
                    <div key={c.company} className="border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-lg bg-blue-600 text-white font-black text-xs flex items-center justify-center shrink-0">
                            {c.company.slice(0, 2).toUpperCase()}
                          </div>
                          <div>
                            <div className="text-xs font-extrabold text-slate-900">{c.company}</div>
                            <div className="text-[11px] text-slate-500">{c.roles.length} live roles</div>
                          </div>
                        </div>
                        <ul className="mt-2 text-[11px] text-slate-600 list-disc pl-4 space-y-0.5">
                          {c.roles.slice(0, 2).map((r, i) => (
                            <li key={i} className="truncate">{r}</li>
                          ))}
                        </ul>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCompanyFilter(c.company);
                          setShowAllCompaniesModal(false);
                        }}
                        className="w-full py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-bold"
                      >
                        View jobs
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
