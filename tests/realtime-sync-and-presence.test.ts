import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { UserSessionRecord } from '@/lib/realtime/presenceServer';

const memRows = new Map<string, Record<string, unknown>>();

vi.mock('@/lib/db/nodeDb', () => ({
  getSqliteDb: () => ({
    exec: () => {},
    prepare: (sql: string) => ({
      run: (...args: unknown[]) => {
        if (sql.includes("status = 'OFFLINE'") && sql.includes('ON CONFLICT')) {
          const [userId, sessionId, fullName, email, role, mod, loginAt, lastSeenAt, logoutAt, updatedAt, updLogout, updAt] = args;
          const key = `${userId}::${sessionId}`;
          const prev = memRows.get(key);
          if (prev) {
            memRows.set(key, { ...prev, status: 'OFFLINE', logout_at: updLogout, updated_at: updAt });
          } else {
            memRows.set(key, {
              user_id: userId,
              session_id: sessionId,
              full_name: fullName,
              email,
              role,
              status: 'OFFLINE',
              current_module: mod,
              login_at: loginAt,
              last_seen_at: lastSeenAt,
              logout_at: logoutAt,
              updated_at: updatedAt,
            });
          }
          return;
        }
        if (sql.includes('INSERT INTO user_sessions')) {
          const [userId, sessionId, fullName, email, role, status, mod, loginAt, lastSeenAt, updatedAt, isLoginEvent] = args;
          const key = `${userId}::${sessionId}`;
          const prev = memRows.get(key);
          memRows.set(key, {
            user_id: userId,
            session_id: sessionId,
            full_name: fullName,
            email,
            role,
            status,
            current_module: mod,
            login_at: prev && !isLoginEvent ? prev.login_at : loginAt,
            last_seen_at: lastSeenAt,
            logout_at: null,
            updated_at: updatedAt,
          });
        }
      },
      all: () => Array.from(memRows.values()),
    }),
  }),
}));

import {
  aggregateLiveUsers,
  normalizeCanonicalRole,
  upsertUserSession,
  listLocalUserSessions,
} from '@/lib/realtime/presenceServer';

describe('Real-Time Presence & Multi-Role Session Aggregation', () => {
  beforeEach(() => {
    memRows.clear();
  });

  it('normalizes canonical roles accurately across Student, Faculty, TPO, and Admin', () => {
    expect(normalizeCanonicalRole('student')).toBe('STUDENT');
    expect(normalizeCanonicalRole('faculty')).toBe('FACULTY');
    expect(normalizeCanonicalRole('tpo')).toBe('TPO');
    expect(normalizeCanonicalRole('dpo')).toBe('TPO');
    expect(normalizeCanonicalRole('hod')).toBe('TPO');
    expect(normalizeCanonicalRole('department_coordinator')).toBe('TPO');
    expect(normalizeCanonicalRole('admin')).toBe('ADMIN');
    expect(normalizeCanonicalRole('institution_admin')).toBe('ADMIN');
    expect(normalizeCanonicalRole('super_admin')).toBe('ADMIN');
  });

  it('keeps user ONLINE when closing one tab while another tab session remains active', () => {
    upsertUserSession({
      userId: 'u-stu-1',
      sessionId: 'tab-1',
      fullName: 'Aarav Rao',
      email: 'aarav@pesitm.edu.in',
      role: 'STUDENT',
      status: 'ONLINE',
      currentModule: 'Dashboard',
      isLoginEvent: true,
    });
    upsertUserSession({
      userId: 'u-stu-1',
      sessionId: 'tab-2',
      fullName: 'Aarav Rao',
      email: 'aarav@pesitm.edu.in',
      role: 'STUDENT',
      status: 'ONLINE',
      currentModule: 'Student Profile',
      isLoginEvent: true,
    });

    upsertUserSession({
      userId: 'u-stu-1',
      sessionId: 'tab-1',
      fullName: 'Aarav Rao',
      email: 'aarav@pesitm.edu.in',
      role: 'STUDENT',
      status: 'OFFLINE',
      currentModule: 'Dashboard',
    });

    const aggregated = aggregateLiveUsers(listLocalUserSessions());
    expect(aggregated).toHaveLength(1);
    expect(aggregated[0].status).toBe('ONLINE');
    expect(aggregated[0].activeSessionCount).toBe(1);
    expect(aggregated[0].currentModule).toBe('Student Profile');

    upsertUserSession({
      userId: 'u-stu-1',
      sessionId: 'tab-2',
      fullName: 'Aarav Rao',
      email: 'aarav@pesitm.edu.in',
      role: 'STUDENT',
      status: 'OFFLINE',
      currentModule: 'Student Profile',
    });

    const afterAllClosed = aggregateLiveUsers(listLocalUserSessions());
    expect(afterAllClosed).toHaveLength(1);
    expect(afterAllClosed[0].status).toBe('OFFLINE');
    expect(afterAllClosed[0].activeSessionCount).toBe(0);
    expect(afterAllClosed[0].logoutAt).toBeTruthy();
  });

  it('tracks all 4 canonical roles simultaneously with real full names', () => {
    const roles: Array<{ id: string; role: 'STUDENT' | 'FACULTY' | 'TPO' | 'ADMIN'; name: string; mod: string }> = [
      { id: 'u1', role: 'STUDENT', name: 'Student', mod: 'Practice Arena' },
      { id: 'u2', role: 'FACULTY', name: 'Faculty', mod: 'Faculty Live Monitor' },
      { id: 'u3', role: 'TPO', name: 'TPO', mod: 'TPO Dashboard' },
      { id: 'u4', role: 'ADMIN', name: 'Admin', mod: 'Admin Dashboard' },
    ];

    for (const r of roles) {
      upsertUserSession({
        userId: r.id,
        sessionId: `sess-${r.id}`,
        fullName: r.name,
        email: `${r.id}@pesitm.edu.in`,
        role: r.role,
        status: 'ONLINE',
        currentModule: r.mod,
        isLoginEvent: true,
      });
    }

    const aggregated = aggregateLiveUsers(listLocalUserSessions());
    expect(aggregated).toHaveLength(4);
    for (const r of roles) {
      const match = aggregated.find((u) => u.userId === r.id);
      expect(match?.role).toBe(r.role);
      expect(match?.fullName).toBe(r.name);
      expect(match?.status).toBe('ONLINE');
      expect(match?.currentModule).toBe(r.mod);
    }
  });

  it('marks stale heartbeats (>2 min) as OFFLINE automatically', () => {
    const threeMinutesAgo = new Date(Date.now() - 3 * 60 * 1000).toISOString();
    const staleRecord: UserSessionRecord = {
      userId: 'u-stale',
      sessionId: 'sess-stale',
      fullName: 'Stale Session User',
      email: 'stale@pesitm.edu.in',
      role: 'STUDENT',
      status: 'ONLINE',
      currentModule: 'Dashboard',
      loginAt: threeMinutesAgo,
      lastSeenAt: threeMinutesAgo,
      logoutAt: null,
      updatedAt: threeMinutesAgo,
    };
    const aggregated = aggregateLiveUsers([staleRecord]);

    expect(aggregated).toHaveLength(1);
    expect(aggregated[0].status).toBe('OFFLINE');
    expect(aggregated[0].activeSessionCount).toBe(0);
  });
});
