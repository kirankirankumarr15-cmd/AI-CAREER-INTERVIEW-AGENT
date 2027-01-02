'use client';

const TAB_SESSION_KEY = 'prism_tab_session_id';
const TRACKED_LOGIN_KEY = 'prism_tab_login_tracked';
const SYNC_CHANNEL_NAME = 'prism-realtime-sync';

export interface SyncBroadcastEvent {
  topic: 'profile' | 'projects' | 'assignments' | 'presence' | 'all';
  userId?: string;
  action?: string;
  at: number;
}

/**
 * Returns a stable per-browser-tab session ID so multiple tabs open for the same
 * user maintain distinct rows in `user_sessions`, and closing one tab keeps
 * other open tabs ONLINE.
 */
export function getTabSessionId(): string {
  if (typeof window === 'undefined') return 'ssr-session';
  try {
    let existing = window.sessionStorage.getItem(TAB_SESSION_KEY);
    if (!existing || existing.length < 8) {
      existing =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? `sess-${crypto.randomUUID()}`
          : `sess-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      window.sessionStorage.setItem(TAB_SESSION_KEY, existing);
    }
    return existing;
  } catch {
    return `sess-mem-${Date.now().toString(36)}`;
  }
}

export function resetTabSessionId(): string {
  if (typeof window === 'undefined') return 'ssr-session';
  try {
    window.sessionStorage.removeItem(TAB_SESSION_KEY);
    window.sessionStorage.removeItem(TRACKED_LOGIN_KEY);
  } catch {}
  return getTabSessionId();
}

export function hasTrackedTabLogin(sessionId: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.sessionStorage.getItem(TRACKED_LOGIN_KEY) === sessionId;
  } catch {
    return false;
  }
}

export function markTrackedTabLogin(sessionId: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(TRACKED_LOGIN_KEY, sessionId);
  } catch {}
}

export function notifyCrossTabSync(
  topic: SyncBroadcastEvent['topic'],
  userId?: string,
  action?: string
): void {
  if (typeof window === 'undefined') return;
  const payload: SyncBroadcastEvent = {
    topic,
    userId,
    action,
    at: Date.now(),
  };

  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const bc = new BroadcastChannel(SYNC_CHANNEL_NAME);
      bc.postMessage(payload);
      bc.close();
    }
  } catch {}

  try {
    window.localStorage.setItem('prism_last_sync_ping', JSON.stringify(payload));
  } catch {}
}
