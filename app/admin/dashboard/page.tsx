'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  Users,
  CheckCircle2,
  FileText,
  Clock,
  Mic,
  Award,
  AlertTriangle,
  Building2,
  Filter,
  ArrowRight,
  TrendingUp,
  Sparkles,
  BarChart3,
  RefreshCw,
} from 'lucide-react';
import type { AdminDashboardResponse, AdminFilters } from '@/lib/admin/types';
import { LiveUserActivityCard } from '@/components/admin/LiveUserActivityCard';
import { useRealtimeSync } from '@/lib/realtime/useRealtimeSync';

interface PracticeDashboardData {
  dataSource: 'local' | 'supabase';
  summary: {
    totalStudents: number;
    activeStudents: number;
    solvedProblems: number;
    attemptRecords: number;
    averageSolvedPerActiveStudent: number;
  };
  students: Array<{
    userId: string;
    fullName: string;
    email: string;
    department: string;
    solvedProblems: number;
    attemptRecords: number;
    accuracy: number;
  }>;
  warning?: string;
}

export default function AdminDashboardPage() {
  const [data, setData] = useState<AdminDashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [practiceData, setPracticeData] = useState<PracticeDashboardData | null>(null);
  const [practiceLoading, setPracticeLoading] = useState(true);
  const [practiceError, setPracticeError] = useState<string | null>(null);

  // Filters state
  const [filters, setFilters] = useState<AdminFilters>({
    academicYear: '2026-2027',
    departmentId: null,
    batch: null,
    course: null,
    assessmentId: null,
    targetRole: null,
    dateRange: '30d',
    threshold: 65,
  });

  const fetchDashboard = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const q = new URLSearchParams();
      if (filters.academicYear) q.set('academicYear', filters.academicYear);
      if (filters.departmentId) q.set('departmentId', filters.departmentId);
      if (filters.batch) q.set('batch', filters.batch);
      if (filters.dateRange) q.set('dateRange', filters.dateRange);

      const res = await fetch(`/api/admin/dashboard?${q.toString()}`);
      if (!res.ok) {
        const error = await res.json().catch(() => ({}));
        throw new Error(error.message || error.error || 'Failed to load institutional dashboard');
      }
      const resJson = await res.json();
      setData(resJson);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error fetching dashboard data');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  const fetchPracticeData = useCallback(async () => {
    setPracticeLoading(true);
    setPracticeError(null);
    try {
      const res = await fetch('/api/admin/practice', { cache: 'no-store' });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(payload.message || payload.error || 'Failed to load student practice records.');
      setPracticeData(payload);
    } catch (err) {
      setPracticeError(err instanceof Error ? err.message : 'Unable to load student practice records.');
    } finally {
      setPracticeLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPracticeData();
  }, [fetchPracticeData]);

  const syncAllAdminData = useCallback(async () => {
    await Promise.all([fetchDashboard(), fetchPracticeData()]);
  }, [fetchDashboard, fetchPracticeData]);

  const { realtimeConnected } = useRealtimeSync({
    channelKey: 'admin-dashboard',
    tables: [
      'profiles',
      'projects',
      'weekly_assignments',
      'skills',
      'certifications',
      'user_sessions',
      'assessment_attempts',
      'interview_sessions',
    ],
    topics: ['all'],
    onSync: syncAllAdminData,
    fallbackIntervalMs: 3000,
    debounceMs: 350,
  });

  if (loading && !data && !practiceData) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-28 bg-slate-200/70 rounded-2xl" />
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          {Array.from({ length: 10 }).map((_, i) => (
            <div key={i} className="h-24 bg-slate-200/70 rounded-xl" />
          ))}
        </div>
      </div>
    );
  }
  const stats = data?.stats;
  const kpis = {
    totalStudents: stats?.totalStudents ?? 0,
    activeStudents: stats?.activeStudents ?? 0,
    verifiedProfiles: stats?.verifiedProfiles ?? 0,
    completedResumes: stats?.completedResumes ?? 0,
    assessmentParticipation: stats?.assessmentParticipation?.percentage ?? 0,
    interviewParticipation: stats?.interviewParticipation?.percentage ?? 0,
    avgTechnicalScore: stats?.avgTechnicalScore,
    avgInterviewScore: stats?.avgInterviewScore,
    readyCount: stats?.readinessMet ?? 0,
    needsPrepCount: stats?.needsPreparation ?? 0,
  };

  const actionCenter = data?.actionCenter || [];
  const practiceStudents = [...(practiceData?.students || [])]
    .sort((a, b) => b.solvedProblems - a.solvedProblems || b.attemptRecords - a.attemptRecords)
    .slice(0, 10);
  const readinessPercent = (count: number) =>
    kpis.totalStudents > 0 ? Math.round((count / kpis.totalStudents) * 100) : 0;

  return (
    <div className="space-y-8 animate-fade-in-up pb-12">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <span className="text-[10px] font-extrabold text-blue-600 uppercase tracking-widest flex items-center gap-1.5 mb-1">
            <Building2 className="h-3.5 w-3.5" /> Institutional Command Center
          </span>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Welcome back, {data?.context?.userName || 'Placement Officer'}
          </h1>
          <p className="text-xs text-slate-500 font-medium mt-0.5">
            Institution: <strong>{data?.context?.organizationName || 'PESITM Shivamogga'}</strong> • Academic Year: <strong>{data?.context?.academicYear || 'All periods'}</strong>
          </p>
        </div>

        {errorMsg && !data && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 flex flex-wrap items-center justify-between gap-2">
            <span>Institution analytics could not load: {errorMsg}</span>
            <button type="button" onClick={fetchDashboard} className="font-bold underline">Retry</button>
          </div>
        )}
        {loading && !data && !errorMsg && (
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-500">
            Loading institutional placement metrics…
          </div>
        )}

        {data?.dataSource === 'unavailable' && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
            <strong>Institution analytics are unavailable.</strong> {data.error || 'Connect the institution database to display placement metrics.'}
          </div>
        )}

        <button
          onClick={fetchDashboard}
          className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all self-start md:self-auto"
        >
          <RefreshCw className="h-3.5 w-3.5 text-blue-600" />
          <span>Refresh Metrics</span>
        </button>
      </div>

      {/* Filter Toolbar */}
      <div className="card p-4 rounded-xl border border-slate-200 flex flex-wrap items-center gap-3 bg-white">
        <span className="text-xs font-bold text-slate-500 flex items-center gap-1.5 mr-2">
          <Filter className="h-3.5 w-3.5 text-blue-600" /> Cohort Filters:
        </span>

        {/* Academic Year */}
        <select
          value={filters.academicYear || ''}
          onChange={(e) => setFilters({ ...filters, academicYear: e.target.value })}
          className="text-xs font-bold p-2 rounded-lg border border-slate-200 bg-slate-50 text-slate-800"
        >
          <option value="">All academic years</option>
          {(data?.filterOptions.academicYears || []).map((year) => (
            <option key={year} value={year}>AY {year}</option>
          ))}
        </select>

        {/* Department Filter */}
        <select
          value={filters.departmentId || ''}
          onChange={(e) => setFilters({ ...filters, departmentId: e.target.value || null })}
          className="text-xs font-bold p-2 rounded-lg border border-slate-200 bg-slate-50 text-slate-800"
        >
          <option value="">All Departments</option>
          {(data?.filterOptions.departments || []).map((department) => (
            <option key={department.id} value={department.id}>{department.name}</option>
          ))}
        </select>

        {/* Date Range */}
        <select
          value={filters.dateRange || '30d'}
          onChange={(e) => setFilters({ ...filters, dateRange: e.target.value })}
          className="text-xs font-bold p-2 rounded-lg border border-slate-200 bg-slate-50 text-slate-800"
        >
          <option value="7d">Last 7 Days</option>
          <option value="30d">Last 30 Days</option>
          <option value="90d">Last 90 Days</option>
          <option value="all">Entire Academic Year</option>
        </select>
      </div>

      <LiveUserActivityCard title="LIVE USER ACTIVITY" />

      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">Student Login & Practice Activity</h2>
            <p className="mt-1 text-xs text-slate-500">
              Real student accounts, problem solutions, and saved practice records.
              {practiceData?.dataSource === 'local' ? ' Source: Institutional Sync.' : ''}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              {realtimeConnected ? 'Realtime Sync Active' : 'Auto-sync Active'}
            </span>
            <button
              type="button"
              onClick={fetchPracticeData}
              className="px-3 py-2 rounded-lg bg-white border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-2"
            >
              <RefreshCw className={`h-3.5 w-3.5 text-blue-600 ${practiceLoading ? 'animate-spin' : ''}`} />
              Refresh activity
            </button>
          </div>
        </div>

        {practiceError && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 flex flex-wrap items-center justify-between gap-2">
            <span>{practiceError}</span>
            <button type="button" onClick={fetchPracticeData} className="font-bold underline">Retry</button>
          </div>
        )}
        {practiceData?.warning && practiceData?.dataSource !== 'local' && (
          <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">{practiceData.warning}</p>
        )}

        <div className="grid grid-cols-2 xl:grid-cols-5 gap-3">
          {[
            { label: 'Registered students', value: practiceData?.summary.totalStudents, icon: Users, tone: 'text-blue-700 bg-blue-50' },
            { label: 'Students who practiced', value: practiceData?.summary.activeStudents, icon: TrendingUp, tone: 'text-indigo-700 bg-indigo-50' },
            { label: 'Problems solved', value: practiceData?.summary.solvedProblems, icon: CheckCircle2, tone: 'text-emerald-700 bg-emerald-50' },
            { label: 'Saved attempt records', value: practiceData?.summary.attemptRecords, icon: FileText, tone: 'text-violet-700 bg-violet-50' },
            { label: 'Solved per active student', value: practiceData?.summary.averageSolvedPerActiveStudent, icon: Award, tone: 'text-amber-700 bg-amber-50' },
          ].map((metric) => {
            const Icon = metric.icon;
            return (
              <div key={metric.label} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className={`h-9 w-9 rounded-lg flex items-center justify-center ${metric.tone}`}>
                  <Icon className="h-4 w-4" />
                </div>
                <p className="mt-3 text-[10px] font-bold uppercase tracking-wider text-slate-500">{metric.label}</p>
                <p className="mt-1 text-2xl font-black text-slate-900 tabular-nums">
                  {practiceLoading && !practiceData ? '—' : (metric.value ?? 0).toLocaleString()}
                </p>
              </div>
            );
          })}
        </div>

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">Student practice records</h3>
              <p className="mt-0.5 text-[11px] text-slate-500">Ranked by solved problems; attempt records are unique student-question rows.</p>
            </div>
            <span className="text-xs font-bold text-slate-500">{practiceData?.students.length || 0} students</span>
          </div>
          {practiceLoading && !practiceData ? (
            <div className="p-6 text-center text-xs text-slate-500">Loading student practice activity…</div>
          ) : practiceError ? (
            <div className="p-6 text-center text-xs text-slate-500">Practice records are unavailable until the data source is connected.</div>
          ) : practiceStudents.length === 0 ? (
            <div className="p-8 text-center">
              <CheckCircle2 className="mx-auto h-8 w-8 text-slate-300" />
              <p className="mt-2 text-sm font-bold text-slate-700">No practice records yet</p>
              <p className="mt-1 text-xs text-slate-500">Student accounts and solved problems will appear here after activity is recorded.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left">
                <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-5 py-3 font-bold">Student</th>
                    <th className="px-4 py-3 font-bold">Department</th>
                    <th className="px-4 py-3 text-right font-bold">Solved</th>
                    <th className="px-4 py-3 text-right font-bold">Attempt records</th>
                    <th className="px-5 py-3 text-right font-bold">Accuracy</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {practiceStudents.map((student) => (
                    <tr key={student.userId} className="text-xs hover:bg-slate-50/70">
                      <td className="px-5 py-3">
                        <p className="font-bold text-slate-900">{student.fullName}</p>
                        <p className="mt-0.5 text-[11px] text-slate-500">{student.email}</p>
                      </td>
                      <td className="px-4 py-3 text-slate-600">{student.department || '—'}</td>
                      <td className="px-4 py-3 text-right font-extrabold text-emerald-700">{student.solvedProblems}</td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-700">{student.attemptRecords}</td>
                      <td className="px-5 py-3 text-right font-bold text-slate-700">{student.accuracy}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {data ? (
      <>
      {/* 10 Key Performance Indicators (KPIs) */}
      <div className="space-y-2">
        <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
          Institutional Placement Metrics (10 Real Indicators)
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3.5">
          {/* 1. Total Students */}
          <div className="card p-3.5 rounded-xl border border-slate-200 bg-white">
            <span className="text-[10px] font-bold text-slate-400 uppercase">1. Enrolled Students</span>
            <p className="text-xl font-black text-slate-900 mt-0.5">{kpis.totalStudents}</p>
          </div>
          {/* 2. Active Students */}
          <div className="card p-3.5 rounded-xl border border-slate-200 bg-white">
            <span className="text-[10px] font-bold text-slate-400 uppercase">2. Active (30d)</span>
            <p className="text-xl font-black text-blue-600 mt-0.5">{kpis.activeStudents}</p>
          </div>
          {/* 3. Verified Profiles */}
          <div className="card p-3.5 rounded-xl border border-slate-200 bg-white">
            <span className="text-[10px] font-bold text-slate-400 uppercase">3. Verified Profiles</span>
            <p className="text-xl font-black text-emerald-600 mt-0.5">{kpis.verifiedProfiles}</p>
          </div>
          {/* 4. Completed Resumes */}
          <div className="card p-3.5 rounded-xl border border-slate-200 bg-white">
            <span className="text-[10px] font-bold text-slate-400 uppercase">4. Resumes Audited</span>
            <p className="text-xl font-black text-slate-900 mt-0.5">{kpis.completedResumes}</p>
          </div>
          {/* 5. Assessment Partic. */}
          <div className="card p-3.5 rounded-xl border border-slate-200 bg-white">
            <span className="text-[10px] font-bold text-slate-400 uppercase">5. Assessment Rate</span>
            <p className="text-xl font-black text-slate-900 mt-0.5">{kpis.assessmentParticipation}%</p>
          </div>
          {/* 6. Interview Partic. */}
          <div className="card p-3.5 rounded-xl border border-slate-200 bg-white">
            <span className="text-[10px] font-bold text-slate-400 uppercase">6. Interview Rate</span>
            <p className="text-xl font-black text-slate-900 mt-0.5">{kpis.interviewParticipation}%</p>
          </div>
          {/* 7. Avg Tech Score */}
          <div className="card p-3.5 rounded-xl border border-slate-200 bg-white">
            <span className="text-[10px] font-bold text-slate-400 uppercase">7. Avg Tech Score</span>
            <p className="text-xl font-black text-blue-600 mt-0.5">{kpis.avgTechnicalScore == null ? '—' : `${kpis.avgTechnicalScore}%`}</p>
          </div>
          {/* 8. Avg Interview Score */}
          <div className="card p-3.5 rounded-xl border border-slate-200 bg-white">
            <span className="text-[10px] font-bold text-slate-400 uppercase">8. Avg Interview</span>
            <p className="text-xl font-black text-purple-600 mt-0.5">{kpis.avgInterviewScore == null ? '—' : `${kpis.avgInterviewScore}%`}</p>
          </div>
          {/* 9. Placement Ready */}
          <div className="card p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/50">
            <span className="text-[10px] font-bold text-emerald-700 uppercase">9. Placement Ready</span>
            <p className="text-xl font-black text-emerald-800 mt-0.5">{kpis.readyCount}</p>
          </div>
          {/* 10. Needs Preparation */}
          <div className="card p-3.5 rounded-xl border border-rose-200 bg-rose-50/50">
            <span className="text-[10px] font-bold text-rose-700 uppercase">10. Needs Support</span>
            <p className="text-xl font-black text-rose-800 mt-0.5">{kpis.needsPrepCount}</p>
          </div>
        </div>
      </div>

      {/* Action Center & Readiness Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Action Center (2 cols) */}
        <div className="lg:col-span-2 card p-6 rounded-2xl border border-slate-200 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-blue-600" />
              <h2 className="text-base font-extrabold text-slate-900">Institutional Action Center</h2>
            </div>
            <span className="text-xs font-bold text-slate-500">Live Priorities</span>
          </div>

          <div className="space-y-3">
            {actionCenter.length === 0 && (
              <p className="rounded-xl bg-slate-50 px-4 py-5 text-center text-xs text-slate-500">
                No current priorities from the available student data.
              </p>
            )}
            {actionCenter.map((act) => (
              <div
                key={act.key}
                className="p-4 rounded-xl border border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-blue-300 transition-all"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`h-2 w-2 rounded-full ${
                        act.severity === 'high'
                          ? 'bg-rose-500'
                          : act.severity === 'medium'
                          ? 'bg-amber-500'
                          : 'bg-blue-500'
                      }`}
                    />
                    <h3 className="text-sm font-extrabold text-slate-900">{act.label}</h3>
                  </div>
                  <p className="text-xs text-slate-500 font-medium mt-0.5">{act.description}</p>
                </div>

                <Link
                  href={act.href}
                  className="shrink-0 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm transition-all"
                >
                  <span>View students</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            ))}
          </div>
        </div>

        {/* Readiness Overview Summary */}
        <div className="card p-6 rounded-2xl border border-slate-200 flex flex-col justify-between space-y-4">
          <div>
            <span className="text-[10px] font-extrabold text-blue-600 uppercase tracking-wider">
              Cohort Readiness
            </span>
            <h2 className="text-base font-extrabold text-slate-900 mt-1">Preparedness Distribution</h2>
          </div>

          <div className="space-y-3">
            <div>
              <div className="flex justify-between text-xs font-bold mb-1">
                <span className="text-emerald-700">Highly Prepared (75%+)</span>
                <span className="text-slate-900">{readinessPercent(kpis.readyCount)}%</span>
              </div>
              <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full bg-emerald-600 rounded-full"
                  style={{ width: `${readinessPercent(kpis.readyCount)}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs font-bold mb-1">
                <span className="text-blue-700">Moderately Prepared (60-74%)</span>
                <span className="text-slate-900">
                  {readinessPercent(Math.max(0, kpis.totalStudents - kpis.readyCount - kpis.needsPrepCount))}%
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full bg-blue-600 rounded-full"
                  style={{
                    width: `${readinessPercent(Math.max(0, kpis.totalStudents - kpis.readyCount - kpis.needsPrepCount))}%`,
                  }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs font-bold mb-1">
                <span className="text-rose-700">Needs Support (&lt;60%)</span>
                <span className="text-slate-900">{readinessPercent(kpis.needsPrepCount)}%</span>
              </div>
              <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full bg-rose-600 rounded-full"
                  style={{ width: `${readinessPercent(kpis.needsPrepCount)}%` }}
                />
              </div>
            </div>
          </div>

          <Link
            href="/admin/analytics/readiness"
            className="w-full py-2.5 rounded-xl border border-slate-200 text-center text-xs font-bold text-slate-700 hover:bg-slate-50 transition-colors block"
          >
            Explore Complete Cohort Analytics →
          </Link>
        </div>
      </div>
      </>
      ) : null}
    </div>
  );
}
