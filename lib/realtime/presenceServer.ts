import { getSqliteDb } from '@/lib/db/nodeDb';

export type CanonicalPresenceRole = 'STUDENT' | 'FACULTY' | 'TPO' | 'ADMIN';
export type SessionPresenceStatus = 'ONLINE' | 'IDLE' | 'OFFLINE';

export interface UserSessionRecord {
  userId: string;
  sessionId: string;
  fullName: string;
  email: string;
  role: CanonicalPresenceRole;
  status: SessionPresenceStatus;
  currentModule: string;
  loginAt: string;
  lastSeenAt: string;
  logoutAt: string | null;
  updatedAt: string;
}

export interface AggregatedLiveUser {
  userId: string;
  fullName: string;
  email: string;
  role: CanonicalPresenceRole;
  status: 'ONLINE' | 'OFFLINE';
  activeSessionCount: number;
  currentModule: string;
  lastLoginAt: string;
  lastSeenAt: string;
  logoutAt: string | null;
}

const SESSION_TIMEOUT_MS = 2 * 60 * 1000;

export function normalizeCanonicalRole(rawRole: string | null | undefined): CanonicalPresenceRole {
  const r = String(rawRole || '').trim().toLowerCase();
  if (r === 'faculty') return 'FACULTY';
  if (r === 'tpo' || r === 'dpo' || r === 'department_coordinator' || r === 'hod') return 'TPO';
  if (r === 'admin' || r === 'institution_admin' || r === 'super_admin') return 'ADMIN';
  return 'STUDENT';
}

function ensureUserSessionsTable() {
  const db = getSqliteDb();
  db.exec(`
    CREATE TABLE IF NOT EXISTS user_sessions (
      user_id TEXT NOT NULL,
      session_id TEXT NOT NULL,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL,
      role TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'ONLINE',
      current_module TEXT NOT NULL DEFAULT 'Dashboard',
      login_at TEXT NOT NULL,
      last_seen_at TEXT NOT NULL,
      logout_at TEXT,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (user_id, session_id)
    );
    CREATE INDEX IF NOT EXISTS idx_us_user_status ON user_sessions(user_id, status, last_seen_at);
  `);
  return db;
}

export function upsertUserSession(params: {
  userId: string;
  sessionId: string;
  fullName: string;
  email: string;
  role: CanonicalPresenceRole;
  status: SessionPresenceStatus;
  currentModule?: string;
  isLoginEvent?: boolean;
}): void {
  const db = ensureUserSessionsTable();
  const nowIso = new Date().toISOString();
  const mod = params.currentModule || 'Dashboard';

  if (params.status === 'OFFLINE') {
    db.prepare(
      `INSERT INTO user_sessions (user_id, session_id, full_name, email, role, status, current_module, login_at, last_seen_at, logout_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'OFFLINE', ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, session_id) DO UPDATE SET
         status = 'OFFLINE',
         logout_at = ?,
         updated_at = ?`
    ).run(
      params.userId,
      params.sessionId,
      params.fullName,
      params.email,
      params.role,
      mod,
      nowIso,
      nowIso,
      nowIso,
      nowIso,
      nowIso,
      nowIso
    );
    return;
  }

  db.prepare(
    `INSERT INTO user_sessions (user_id, session_id, full_name, email, role, status, current_module, login_at, last_seen_at, logout_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)
     ON CONFLICT(user_id, session_id) DO UPDATE SET
       full_name = excluded.full_name,
       email = excluded.email,
       role = excluded.role,
       status = excluded.status,
       current_module = excluded.current_module,
       login_at = CASE WHEN ? = 1 THEN excluded.login_at ELSE user_sessions.login_at END,
       last_seen_at = excluded.last_seen_at,
       logout_at = NULL,
       updated_at = excluded.updated_at`
  ).run(
    params.userId,
    params.sessionId,
    params.fullName,
    params.email,
    params.role,
    params.status,
    mod,
    nowIso,
    nowIso,
    nowIso,
    params.isLoginEvent ? 1 : 0
  );
}

/**
 * Computes per-user online/offline state across all open sessions:
 * A user stays ONLINE as long as ANY session row is active within SESSION_TIMEOUT_MS.
 */
export function aggregateLiveUsers(rows: UserSessionRecord[], nowMs = Date.now()): AggregatedLiveUser[] {
  const byUser = new Map<string, UserSessionRecord[]>();
  for (const row of rows) {
    const existing = byUser.get(row.userId) || [];
    existing.push(row);
    byUser.set(row.userId, existing);
  }

  const users: AggregatedLiveUser[] = [];
  for (const [userId, sessions] of byUser.entries()) {
    const sorted = [...sessions].sort(
      (a, b) => new Date(b.lastSeenAt).getTime() - new Date(a.lastSeenAt).getTime()
    );
    const activeSessions = sorted.filter((s) => {
      if (s.status === 'OFFLINE') return false;
      const seenMs = new Date(s.lastSeenAt).getTime();
      return !Number.isNaN(seenMs) && nowMs - seenMs <= SESSION_TIMEOUT_MS;
    });

    const latest = activeSessions[0] || sorted[0];
    const latestLogin = [...sorted].sort(
      (a, b) => new Date(b.loginAt).getTime() - new Date(a.loginAt).getTime()
    )[0];

    users.push({
      userId,
      fullName: latest.fullName,
      email: latest.email,
      role: latest.role,
      status: activeSessions.length > 0 ? 'ONLINE' : 'OFFLINE',
      activeSessionCount: activeSessions.length,
      currentModule: latest.currentModule || 'Dashboard',
      lastLoginAt: latestLogin?.loginAt || latest.lastSeenAt,
      lastSeenAt: latest.lastSeenAt,
      logoutAt: activeSessions.length > 0 ? null : latest.logoutAt,
    });
  }

  return users.sort((a, b) => {
    if (a.status !== b.status) return a.status === 'ONLINE' ? -1 : 1;
    return new Date(b.lastLoginAt).getTime() - new Date(a.lastLoginAt).getTime();
  });
}

export function markAllUserSessionsOffline(userId: string): void {
  const db = ensureUserSessionsTable();
  const nowIso = new Date().toISOString();
  db.prepare(
    `UPDATE user_sessions SET status = 'OFFLINE', logout_at = ?, updated_at = ? WHERE user_id = ?`
  ).run(nowIso, nowIso, userId);
}

export function listLocalUserSessions(): UserSessionRecord[] {
  const db = ensureUserSessionsTable();
  const rows = db.prepare('SELECT * FROM user_sessions ORDER BY updated_at DESC LIMIT 500').all() as Array<
    Record<string, unknown>
  >;
  return rows.map((r) => ({
    userId: String(r.user_id),
    sessionId: String(r.session_id),
    fullName: String(r.full_name),
    email: String(r.email),
    role: normalizeCanonicalRole(String(r.role)),
    status: (String(r.status || 'OFFLINE').toUpperCase() as SessionPresenceStatus),
    currentModule: String(r.current_module || 'Dashboard'),
    loginAt: String(r.login_at),
    lastSeenAt: String(r.last_seen_at),
    logoutAt: r.logout_at ? String(r.logout_at) : null,
    updatedAt: String(r.updated_at),
  }));
}
