'use client';

import { useCallback, useEffect, useState } from 'react';
import { Activity, Radio, RefreshCw, Users } from 'lucide-react';
import { useRealtimeSync } from '@/lib/realtime/useRealtimeSync';

export interface LiveActivityUser {
  userId: string;
  fullName: string;
  email: string;
  role: 'STUDENT' | 'FACULTY' | 'TPO' | 'ADMIN';
  status: 'ONLINE' | 'OFFLINE';
  activeSessionCount: number;
  currentModule: string;
  lastLoginAt: string | null;
  lastSeenAt: string | null;
  logoutAt: string | null;
}

interface LiveActivityCounts {
  total: number;
  online: number;
  studentOnline: number;
  facultyOnline: number;
  tpoOnline: number;
  adminOnline: number;
}

function roleBadgeClass(role: LiveActivityUser['role']): string {
  switch (role) {
    case 'ADMIN':
      return 'bg-purple-50 text-purple-700 border-purple-200';
    case 'TPO':
      return 'bg-indigo-50 text-indigo-700 border-indigo-200';
    case 'FACULTY':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    default:
      return 'bg-blue-50 text-blue-700 border-blue-200';
  }
}

export function LiveUserActivityCard({ title = 'LIVE USER ACTIVITY' }: { title?: string }) {
  const [users, setUsers] = useState<LiveActivityUser[]>([]);
  const [counts, setCounts] = useState<LiveActivityCounts>({
    total: 0,
    online: 0,
    studentOnline: 0,
    facultyOnline: 0,
    tpoOnline: 0,
    adminOnline: 0,
  });
  const [roleFilter, setRoleFilter] = useState<'ALL' | 'STUDENT' | 'FACULTY' | 'TPO' | 'ADMIN'>('ALL');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchActivity = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/live-activity', {
        credentials: 'same-origin',
        cache: 'no-store',
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to load live user activity');
      }
      const data = await res.json();
      setUsers(Array.isArray(data.users) ? data.users : []);
      if (data.counts) setCounts(data.counts);
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to fetch live user activity');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchActivity();
  }, [fetchActivity]);

  const { realtimeConnected } = useRealtimeSync({
    channelKey: 'live-user-activity',
    tables: ['user_sessions', 'profiles'],
    topics: ['presence', 'all'],
    onSync: fetchActivity,
    fallbackIntervalMs: 2000,
    debounceMs: 250,
  });

  const filteredUsers = users.filter((u) => roleFilter === 'ALL' || u.role === roleFilter);

  return (
    <section
      data-testid="live-user-activity-section"
      className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden"
    >
      <div className="px-5 py-4 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-emerald-600" />
            <h2 className="text-sm font-black tracking-wider uppercase text-slate-900">
              {title}
            </h2>
            <span
              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                realtimeConnected
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-blue-50 text-blue-700 border-blue-200'
              }`}
            >
              <Radio className="h-3 w-3 animate-pulse" />
              {realtimeConnected ? 'Supabase Realtime' : 'Live Sync Active'}
            </span>
          </div>
          <p className="text-xs text-slate-500">
            Real-time active login status across Students, Faculty, TPO, and Admin portals.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-bold bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5">
            <span className="text-emerald-700">{counts.online} Online</span>
            <span className="text-slate-300">|</span>
            <span className="text-blue-700">Student: {counts.studentOnline}</span>
            <span className="text-slate-300">•</span>
            <span className="text-amber-700">Faculty: {counts.facultyOnline}</span>
            <span className="text-slate-300">•</span>
            <span className="text-indigo-700">TPO: {counts.tpoOnline}</span>
            <span className="text-slate-300">•</span>
            <span className="text-purple-700">Admin: {counts.adminOnline}</span>
          </div>

          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value as typeof roleFilter)}
            aria-label="Filter live activity by role"
            className="text-xs font-bold px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-slate-700"
          >
            <option value="ALL">All Roles ({users.length})</option>
            <option value="STUDENT">Students</option>
            <option value="FACULTY">Faculty</option>
            <option value="TPO">TPO</option>
            <option value="ADMIN">Admin</option>
          </select>

          <button
            type="button"
            onClick={fetchActivity}
            className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-blue-600 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="px-5 py-2.5 bg-rose-50 border-b border-rose-200 text-xs font-semibold text-rose-700">
          {errorMsg}
        </div>
      )}

      {loading && users.length === 0 ? (
        <div className="p-6 text-center text-xs text-slate-500">Loading live session activity...</div>
      ) : filteredUsers.length === 0 ? (
        <div className="p-8 text-center">
          <Users className="mx-auto h-7 w-7 text-slate-300" />
          <p className="mt-2 text-xs font-bold text-slate-700">No active sessions recorded yet</p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Users signing in as Student, Faculty, TPO, or Admin appear here immediately.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3">Name</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Login Status</th>
                <th className="px-4 py-3">Last Login</th>
                <th className="px-5 py-3">Current Module</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredUsers.map((u) => (
                <tr key={u.userId} data-testid={`live-user-row-${u.email}`} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3">
                    <div className="font-bold text-slate-900">{u.fullName}</div>
                    <div className="text-[11px] text-slate-500">{u.email}</div>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-black border uppercase tracking-wider ${roleBadgeClass(
                        u.role
                      )}`}
                    >
                      {u.role}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                        u.status === 'ONLINE'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-slate-100 text-slate-600 border border-slate-200'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          u.status === 'ONLINE' ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
                        }`}
                      />
                      {u.status}
                      {u.status === 'ONLINE' && u.activeSessionCount > 1
                        ? ` (${u.activeSessionCount} tabs)`
                        : ''}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-600 tabular-nums">
                    {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : '—'}
                  </td>
                  <td className="px-5 py-3 font-medium text-slate-700">{u.currentModule || 'Dashboard'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
