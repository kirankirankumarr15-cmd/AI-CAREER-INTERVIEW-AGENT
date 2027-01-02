'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Award,
  Building2,
  CheckCircle2,
  FolderGit2,
  LayoutDashboard,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { StudentHeartbeat } from '@/components/layout/StudentHeartbeat';
import { LiveUserActivityCard } from '@/components/admin/LiveUserActivityCard';
import { useRealtimeSync } from '@/lib/realtime/useRealtimeSync';
import { clientLogout } from '@/lib/auth/logout';

interface TpoStudentRow {
  id: string;
  fullName: string;
  email: string;
  department: string;
  batch: string;
  cgpa?: number;
  targetRole?: string;
  profileCompletion: number;
  readinessScore: number;
  hasConsent: boolean;
  projectsCount?: number;
  assignmentsTotal?: number;
  assignmentsCompleted?: number;
}

export default function TpoDashboardPage() {
  const router = useRouter();
  const [students, setStudents] = useState<TpoStudentRow[]>([]);
  const [stats, setStats] = useState({
    totalStudents: 0,
    readyCount: 0,
    avgReadiness: 0,
    eligibleStudents: 0,
    totalProjects: 0,
    completedAssignments: 0,
    totalAssignments: 0,
  });
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadTpoData = useCallback(async () => {
    try {
      const [dashRes, rosterRes] = await Promise.all([
        fetch('/api/admin/dashboard?dateRange=30d', { credentials: 'same-origin', cache: 'no-store' }),
        fetch('/api/admin/students?pageSize=100', { credentials: 'same-origin', cache: 'no-store' }),
      ]);

      if (dashRes.status === 401 || dashRes.status === 403 || rosterRes.status === 401 || rosterRes.status === 403) {
        router.replace('/login?redirect=/tpo/dashboard');
        return;
      }

      const rosterJson = rosterRes.ok ? await rosterRes.json().catch(() => ({})) : {};
      const dashJson = dashRes.ok ? await dashRes.json().catch(() => ({})) : {};
      const rows: TpoStudentRow[] = Array.isArray(rosterJson.students) ? rosterJson.students : [];
      setStudents(rows);

      const readyCount = rows.filter((s) => (s.readinessScore ?? 0) >= 75).length;
      const eligibleStudents = rows.filter((s) => s.hasConsent && (s.cgpa ?? 0) >= 6.5).length;
      const totalProjects = rows.reduce((acc, s) => acc + (s.projectsCount ?? 0), 0);
      const totalAssignments = rows.reduce((acc, s) => acc + (s.assignmentsTotal ?? 0), 0);
      const completedAssignments = rows.reduce((acc, s) => acc + (s.assignmentsCompleted ?? 0), 0);
      const avgReadiness =
        rows.length > 0
          ? Math.round(rows.reduce((acc, s) => acc + (s.readinessScore ?? 0), 0) / rows.length)
          : 0;

      setStats({
        totalStudents: Math.max(dashJson?.stats?.totalStudents ?? 0, rows.length),
        readyCount: Math.max(dashJson?.stats?.readinessMet ?? 0, readyCount),
        avgReadiness,
        eligibleStudents,
        totalProjects,
        completedAssignments,
        totalAssignments,
      });
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load TPO placement dashboard');
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    loadTpoData();
  }, [loadTpoData]);

  const { realtimeConnected } = useRealtimeSync({
    channelKey: 'tpo-dashboard',
    tables: ['profiles', 'projects', 'weekly_assignments', 'skills', 'certifications', 'user_sessions'],
    topics: ['all'],
    onSync: loadTpoData,
    fallbackIntervalMs: 2500,
    debounceMs: 300,
  });

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 p-4 md:p-8">
      <StudentHeartbeat />
      <div className="max-w-[1400px] mx-auto space-y-6 pb-12">
        {/* Top Bar */}
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <span className="text-[10px] font-extrabold text-indigo-600 uppercase tracking-widest flex items-center gap-1.5 mb-1">
              <Building2 className="h-3.5 w-3.5" /> Training &amp; Placement Officer (TPO) Portal
            </span>
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">
              Placement Readiness &amp; Live Cohort Sync
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Real-time student eligibility, project deliverables, weekly assignment progress, and live session status.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1.5 rounded-xl inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              {realtimeConnected ? 'Supabase Realtime Connected' : 'Real-Time Sync Active'}
            </span>
            <Link
              href="/admin/dashboard"
              className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5"
            >
              <LayoutDashboard className="h-3.5 w-3.5 text-blue-600" />
              Admin Command Center
            </Link>
            <Link
              href="/admin/students"
              className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5"
            >
              <Users className="h-3.5 w-3.5 text-indigo-600" />
              Student Roster
            </Link>
            <button
              type="button"
              onClick={loadTpoData}
              className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={async () => {
                await clientLogout();
                router.replace('/login');
              }}
              className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:text-rose-700 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5"
            >
              <LogOut className="h-3.5 w-3.5" />
              Log out
            </button>
          </div>
        </header>

        {errorMsg && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800">
            {errorMsg}
          </div>
        )}

        {/* TPO KPIs */}
        <section className="grid grid-cols-2 md:grid-cols-5 gap-3.5">
          {[
            { label: 'Total Students', value: stats.totalStudents, icon: Users, tone: 'text-blue-700 bg-blue-50' },
            { label: 'Placement Ready', value: stats.readyCount, icon: ShieldCheck, tone: 'text-emerald-700 bg-emerald-50' },
            { label: 'Avg Readiness', value: `${stats.avgReadiness}%`, icon: Award, tone: 'text-indigo-700 bg-indigo-50' },
            { label: 'Student Projects', value: stats.totalProjects, icon: FolderGit2, tone: 'text-violet-700 bg-violet-50' },
            {
              label: 'Weekly Assignments Done',
              value: `${stats.completedAssignments}/${stats.totalAssignments}`,
              icon: CheckCircle2,
              tone: 'text-amber-700 bg-amber-50',
            },
          ].map((kpi) => {
            const Icon = kpi.icon;
            return (
              <div key={kpi.label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className={`h-9 w-9 rounded-xl flex items-center justify-center ${kpi.tone}`}>
                  <Icon className="h-4 w-4" />
                </div>
                <p className="mt-3 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                  {kpi.label}
                </p>
                <p className="mt-1 text-2xl font-black text-slate-900 tabular-nums">{kpi.value}</p>
              </div>
            );
          })}
        </section>

        {/* Live User Activity across all 4 roles */}
        <LiveUserActivityCard title="LIVE USER ACTIVITY" />

        {/* Live Student Projects, Assignments & Eligibility Table */}
        <section className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-black uppercase tracking-wider text-slate-900">
                Student Progress, Projects &amp; Weekly Assignments
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Synchronized live from Supabase &amp; student workspaces.
              </p>
            </div>
            <span className="text-xs font-bold text-slate-500">{students.length} students</span>
          </div>

          {loading && students.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">Loading cohort records...</div>
          ) : students.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No student records found yet. New updates from student accounts appear automatically.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-extrabold uppercase text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Student</th>
                    <th className="px-4 py-3">Department / Target Role</th>
                    <th className="px-4 py-3">CGPA</th>
                    <th className="px-4 py-3">Projects</th>
                    <th className="px-4 py-3">Weekly Assignments</th>
                    <th className="px-4 py-3">Readiness</th>
                    <th className="px-5 py-3 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {students.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3">
                        <div className="font-bold text-slate-900">{s.fullName}</div>
                        <div className="text-[11px] text-slate-500">{s.email}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-800">{s.department}</div>
                        <div className="text-[11px] text-blue-600 font-semibold">{s.targetRole || '—'}</div>
                      </td>
                      <td className="px-4 py-3 font-bold text-slate-800">{s.cgpa ?? '—'}</td>
                      <td className="px-4 py-3 font-bold text-violet-700">{s.projectsCount ?? 0}</td>
                      <td className="px-4 py-3 font-bold text-amber-700">
                        {s.assignmentsCompleted ?? 0} / {s.assignmentsTotal ?? 0}
                      </td>
                      <td className="px-4 py-3 font-black text-emerald-700">{s.readinessScore}%</td>
                      <td className="px-5 py-3 text-right">
                        <Link
                          href={`/admin/students/${s.id}`}
                          className="text-xs font-bold text-indigo-600 hover:underline inline-flex items-center gap-1"
                        >
                          View <ArrowRight className="h-3 w-3" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
