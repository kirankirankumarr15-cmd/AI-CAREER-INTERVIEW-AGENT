'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useProfileStore } from '@/store/useProfileStore';
import { rankAndFilterJobs } from '@/lib/jobs/relevance';
import {
  CheckCircle2,
  ShieldCheck,
  ExternalLink,
  FileText,
  X,
  Activity,
  Plus,
  Settings2,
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
  const { profile, skills } = useProfileStore();
  const [hideSenior, setHideSenior] = useState(true);
  const [locationFilter, setLocationFilter] = useState<'all' | 'india' | 'remote'>('all');
  const [preparingJobId, setPreparingJobId] = useState<string | null>(null);
  const [showAllCompaniesModal, setShowAllCompaniesModal] = useState(false);
  const [companySearch, setCompanySearch] = useState('');
  const [companySort, setCompanySort] = useState<'roles' | 'az'>('roles');
  const [selectedCompanyFilter, setSelectedCompanyFilter] = useState<string | null>(null);
  const [applications, setApplications] = useState<any[]>([]);
  const [liveJobs, setLiveJobs] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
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

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [appRes, jobsRes] = await Promise.all([
        fetch('/api/applications', { cache: 'no-store' }),
        fetch('/api/jobs/discover', { cache: 'no-store' }),
      ]);
      if (appRes.ok) {
        const data = await appRes.json();
        setApplications(data.applications || []);
        setAuditLogs(data.auditLogs || []);
        if (data.automationRules) setRules(data.automationRules);
      }
      if (jobsRes.ok) {
        const jData = await jobsRes.json();
        const cached = jData.jobs || [];
        const lastFetched = Number(localStorage.getItem('careerpilot_jobs_last_fetched_at') || '0');
        const isStale12h = Date.now() - lastFetched > 12 * 60 * 60 * 1000;
        if (cached.length > 0 && !isStale12h) {
          setLiveJobs(cached.slice(0, 12));
        } else {
          const discoverRes = await fetch('/api/jobs/discover', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ query: 'Software Developer', maxResults: 20 }),
          });
          if (discoverRes.ok) {
            const dData = await discoverRes.json();
            setLiveJobs((dData.jobs || []).slice(0, 12));
            localStorage.setItem('careerpilot_jobs_last_fetched_at', String(Date.now()));
          } else if (cached.length > 0) {
            setLiveJobs(cached.slice(0, 12));
          }
        }
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!profile.targetRole) return;
    fetch('/api/jobs/discover', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: profile.targetRole, maxResults: 20 }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.jobs) setLiveJobs(d.jobs.slice(0, 12));
      })
      .catch(() => {});
  }, [profile.targetRole]);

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

                  {app.apply_url && (
                    <a
                      href={app.apply_url}
                      target="_blank"
                      rel="noreferrer"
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
      {liveJobs.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
          <h2 className="text-sm font-bold text-slate-900">Live Job Opportunities ({liveJobs.length})</h2>
          <div className="grid md:grid-cols-2 gap-3">
            {liveJobs.map((job) => (
              <div key={job.id} className="border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-blue-600">{job.company}</div>
                  <div className="text-sm font-extrabold text-slate-900">{job.title}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">{job.location} • {job.source}</div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={async () => {
                      await fetch('/api/applications', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          action: 'prepare',
                          jobId: job.id,
                          company: job.company,
                          jobTitle: job.title,
                          applyUrl: job.applyUrl,
                          status: 'Awaiting Approval',
                          autonomyMode: rules.autonomyMode,
                        }),
                      });
                      setNotice(`Prepared application for ${job.company} — ${job.title}.`);
                      await load();
                    }}
                    className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
                  >
                    Prepare
                  </button>
                  <a
                    href={
                      job.applyUrl ||
                      `https://www.google.com/search?q=${encodeURIComponent(`${job.company} ${job.title} apply`)}`
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1"
                  >
                    Apply Now <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Audit Trail */}
      {auditLogs.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
            <Activity className="h-4 w-4 text-blue-600" /> Agent &amp; Application Audit Trail
          </h2>
          <div className="space-y-1.5 max-h-48 overflow-auto">
            {auditLogs.slice(0, 15).map((log) => (
              <div key={log.id} className="text-[11px] bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-700">{log.action}</span>
                <span className="text-slate-400">{String(log.created_at).slice(0, 19).replace('T', ' ')}</span>
              </div>
            ))}
          </div>
        </div>
      )}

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
