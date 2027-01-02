'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
  Users,
  Activity,
  Clock,
  Award,
  AlertTriangle,
  Search,
  Download,
  RefreshCw,
  Send,
  X,
} from 'lucide-react';
import { StudentHeartbeat } from '@/components/layout/StudentHeartbeat';
import { useRealtimeSync } from '@/lib/realtime/useRealtimeSync';

interface LiveStudent {
  id: string;
  fullName: string;
  usn: string;
  department: string;
  batch: string;
  status: 'online' | 'idle' | 'offline';
  currentModule: string;
  lastSeenAt: string | null;
  timeTodayMinutes: number;
  lastScore: number | null;
  readinessScore: number;
  projectCount?: number;
  projects?: Array<{ id: string; title: string; techStack?: string[]; verificationStatus?: string }>;
  assignmentTotal?: number;
  assignmentCompleted?: number;
  weeklyAssignments?: Array<{ id: string; weekNumber: number; title: string; status: string }>;
  recentEvents: Array<{ id: string; module: string; action: string; score: number | null; created_at: string }>;
}

export default function FacultyLiveDashboardPage() {
  const router = useRouter();
  const [students, setStudents] = useState<LiveStudent[]>([]);
  const [summary, setSummary] = useState({
    onlineNow: 0,
    practicingNow: 0,
    activeToday: 0,
    avgScoreWeek: 0,
    inactive7Days: 0,
  });
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedStudent, setSelectedStudent] = useState<LiveStudent | null>(null);
  const [nudgeText, setNudgeText] = useState('');
  const [nudgeSent, setNudgeSent] = useState(false);

  const loadLive = useCallback(async () => {
    try {
      const res = await fetch('/api/faculty/live', {
        credentials: 'same-origin',
        cache: 'no-store',
      });
      if (res.status === 401 || res.status === 403) {
        router.push('/login?message=Faculty+access+required');
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to load live students');
      setStudents(data.students || []);
      if (data.summary) setSummary(data.summary);
      setErrorMsg(null);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to load live faculty dashboard');
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    loadLive();
  }, [loadLive]);

  useRealtimeSync({
    channelKey: 'faculty-live',
    tables: ['profiles', 'projects', 'weekly_assignments', 'student_presence', 'user_sessions', 'student_activity_events'],
    topics: ['all'],
    onSync: loadLive,
    fallbackIntervalMs: 2500,
    debounceMs: 300,
  });

  const filtered = students.filter((s) => {
    const q = search.toLowerCase();
    const matchesSearch =
      s.fullName.toLowerCase().includes(q) || s.usn.toLowerCase().includes(q);
    const matchesStatus = statusFilter === 'all' || s.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const exportCsv = () => {
    const headers = ['Name', 'USN', 'Department', 'Status', 'Current Module', 'Time Today (min)', 'Last Score'];
    const rows = filtered.map((s) => [
      s.fullName,
      s.usn,
      s.department,
      s.status,
      s.currentModule,
      String(s.timeTodayMinutes),
      s.lastScore != null ? String(s.lastScore) : '',
    ]);
    const csv = [headers, ...rows].map((r) => r.map((v) => `"${v.replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `faculty-live-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const sendNudge = async () => {
    if (!selectedStudent || !nudgeText.trim()) return;
    const res = await fetch('/api/faculty/live', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ studentId: selectedStudent.id, message: nudgeText.trim() }),
    });
    if (res.ok) {
      setNudgeText('');
      setNudgeSent(true);
      setTimeout(() => setNudgeSent(false), 2500);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-4 md:p-8">
      <StudentHeartbeat />
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-blue-600">
              Faculty Live Monitor
            </p>
            <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white mt-0.5">
              Student Presence &amp; Practice Activity
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Near real-time view of assigned students (auto-refreshes every 15s).
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={exportCsv}
              className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
            >
              <Download className="h-3.5 w-3.5" /> Export CSV
            </button>
            <button
              type="button"
              onClick={loadLive}
              className="px-3.5 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700 font-semibold">
            {errorMsg}
          </div>
        )}

        {/* Top 5 KPI Cards */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          {[
            { label: 'Online Now', value: summary.onlineNow, icon: Users, color: 'text-emerald-600' },
            { label: 'Practicing Now', value: summary.practicingNow, icon: Activity, color: 'text-blue-600' },
            { label: 'Active Today', value: summary.activeToday, icon: Clock, color: 'text-indigo-600' },
            { label: 'Avg Score (Week)', value: `${summary.avgScoreWeek}%`, icon: Award, color: 'text-amber-600' },
            { label: 'Inactive 7+ Days', value: summary.inactive7Days, icon: AlertTriangle, color: 'text-rose-600' },
          ].map((kpi) => {
            const Icon = kpi.icon;
            return (
              <div
                key={kpi.label}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase text-slate-500">{kpi.label}</span>
                  <Icon className={`h-4 w-4 ${kpi.color}`} />
                </div>
                <div className="text-2xl font-black text-slate-900 dark:text-white mt-2">
                  {kpi.value}
                </div>
              </div>
            );
          })}
        </div>

        {/* Filters */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-3" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by student name or USN..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200"
          >
            <option value="all">All Statuses</option>
            <option value="online">Online</option>
            <option value="idle">Idle</option>
            <option value="offline">Offline</option>
          </select>
        </div>

        {/* Live Table */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
          {loading ? (
            <div className="p-6 space-y-3 animate-pulse">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-12 rounded-xl bg-slate-100 dark:bg-slate-800" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              No students online right now. Assigned students will appear here as they log in and practice.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[10px] font-extrabold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3">USN</th>
                    <th className="px-4 py-3">Department</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Current Module</th>
                    <th className="px-4 py-3">Projects</th>
                    <th className="px-4 py-3">Assignments</th>
                    <th className="px-4 py-3">Last Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filtered.map((s) => (
                    <tr
                      key={s.id}
                      onClick={() => setSelectedStudent(s)}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                    >
                      <td className="px-4 py-3 font-bold text-slate-900 dark:text-white">{s.fullName}</td>
                      <td className="px-4 py-3 text-slate-500">{s.usn}</td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{s.department}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                            s.status === 'online'
                              ? 'bg-emerald-100 text-emerald-700'
                              : s.status === 'idle'
                              ? 'bg-amber-100 text-amber-700'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {s.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-700 dark:text-slate-200">{s.currentModule}</td>
                      <td className="px-4 py-3 font-bold text-violet-600">{s.projectCount ?? 0}</td>
                      <td className="px-4 py-3 font-bold text-amber-600">
                        {s.assignmentCompleted ?? 0}/{s.assignmentTotal ?? 0}
                      </td>
                      <td className="px-4 py-3 font-bold text-blue-600">
                        {s.lastScore != null ? `${s.lastScore}%` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Student Detail Drawer */}
        {selectedStudent && (
          <div
            className="fixed inset-0 z-50 bg-black/50 flex justify-end"
            onClick={() => setSelectedStudent(null)}
          >
            <div
              className="w-full max-w-md bg-white dark:bg-slate-900 h-full p-6 overflow-y-auto space-y-5 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
                <div>
                  <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                    {selectedStudent.fullName}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {selectedStudent.usn} • {selectedStudent.department}
                  </p>
                </div>
                <button type="button" onClick={() => setSelectedStudent(null)} className="p-1.5 rounded-lg">
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-extrabold uppercase text-slate-500">
                  Projects ({selectedStudent.projectCount ?? 0}) &amp; Weekly Assignments ({selectedStudent.assignmentCompleted ?? 0}/{selectedStudent.assignmentTotal ?? 0})
                </h3>
                {(selectedStudent.projects || []).map((p) => (
                  <div key={p.id} className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-xs">
                    <div className="font-bold text-slate-800 dark:text-slate-100">{p.title}</div>
                  </div>
                ))}
                {(selectedStudent.weeklyAssignments || []).map((a) => (
                  <div key={a.id} className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-xs flex justify-between">
                    <span className="font-semibold">W{a.weekNumber}: {a.title}</span>
                    <span className="uppercase text-[10px] font-black text-blue-600">{a.status}</span>
                  </div>
                ))}
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-extrabold uppercase text-slate-500">Recent Practice Timeline</h3>
                {selectedStudent.recentEvents.length === 0 ? (
                  <p className="text-xs text-slate-500">No recent practice events recorded.</p>
                ) : (
                  <div className="space-y-2">
                    {selectedStudent.recentEvents.map((ev) => (
                      <div key={ev.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs">
                        <div className="font-bold text-slate-800 dark:text-slate-100">
                          {ev.module} ({ev.action})
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {ev.score != null ? `Score: ${ev.score}% • ` : ''}
                          {new Date(ev.created_at).toLocaleString()}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <h3 className="text-xs font-extrabold uppercase text-slate-500">Send Nudge / Note</h3>
                <div className="flex gap-2">
                  <input
                    value={nudgeText}
                    onChange={(e) => setNudgeText(e.target.value)}
                    placeholder="e.g., Practice 2 DBMS questions today..."
                    className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs bg-white dark:bg-slate-800"
                  />
                  <button
                    type="button"
                    onClick={sendNudge}
                    className="px-3.5 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold inline-flex items-center gap-1"
                  >
                    <Send className="h-3.5 w-3.5" /> Send
                  </button>
                </div>
                {nudgeSent && <p className="text-xs text-emerald-600 font-semibold">Nudge sent!</p>}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
