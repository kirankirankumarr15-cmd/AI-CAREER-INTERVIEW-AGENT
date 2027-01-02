'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import {
  getTabSessionId,
  hasTrackedTabLogin,
  markTrackedTabLogin,
  notifyCrossTabSync,
} from '@/lib/realtime/sessionClient';

function resolveModuleName(pathname: string): string {
  if (pathname.startsWith('/admin/students')) return 'Student Directory';
  if (pathname.startsWith('/admin/analytics')) return 'Admin Analytics';
  if (pathname.startsWith('/admin/knowledge')) return 'Knowledge Base';
  if (pathname.startsWith('/admin/practice')) return 'Practice Bank Review';
  if (pathname.startsWith('/admin')) return 'Admin Dashboard';
  if (pathname.startsWith('/tpo') || pathname.startsWith('/dpo')) return 'TPO Dashboard';
  if (pathname.startsWith('/faculty')) return 'Faculty Live Monitor';
  if (pathname.startsWith('/interview/gd')) return 'Group Discussion';
  if (pathname.startsWith('/interview')) return 'Mock Interview';
  if (pathname.startsWith('/resume/ats')) return 'ATS Analyzer';
  if (pathname.startsWith('/resume')) return 'Resume Studio';
  if (pathname.startsWith('/practice')) return 'Practice Arena';
  if (pathname.startsWith('/learn') || pathname.startsWith('/roadmap')) return 'Learning Roadmap';
  if (pathname.startsWith('/jobs') || pathname.startsWith('/applications')) return 'Job Matching';
  if (pathname.startsWith('/documents')) return 'Documents';
  if (pathname.startsWith('/profile')) return 'Student Profile';
  if (pathname.startsWith('/chat')) return 'Ask CareerPilot';
  return 'Dashboard';
}

export function StudentHeartbeat() {
  const pathname = usePathname() || '/dashboard';
  const currentModule = resolveModuleName(pathname);
  const moduleRef = useRef(currentModule);
  useEffect(() => {
    moduleRef.current = currentModule;
  }, [currentModule]);

  // Send heartbeat on module/route transitions and every 30s
  useEffect(() => {
    const sessionId = getTabSessionId();

    const ping = async (status: 'ONLINE' | 'IDLE') => {
      try {
        await fetch('/api/presence/heartbeat', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sessionId,
            status,
            currentModule: moduleRef.current,
          }),
        });
      } catch {}
    };

    const ensureTracked = async () => {
      if (!hasTrackedTabLogin(sessionId)) {
        try {
          const res = await fetch('/api/auth/track-login', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              sessionId,
              currentModule: moduleRef.current,
            }),
          });
          if (res.ok) {
            markTrackedTabLogin(sessionId);
            notifyCrossTabSync('presence', undefined, 'tab-online');
          }
        } catch {}
      }
      await ping(document.visibilityState === 'visible' ? 'ONLINE' : 'IDLE');
    };

    ensureTracked();

    const interval = setInterval(() => {
      ping(document.visibilityState === 'visible' ? 'ONLINE' : 'IDLE');
    }, 30_000);

    const onVis = () => {
      ping(document.visibilityState === 'visible' ? 'ONLINE' : 'IDLE');
    };

    document.addEventListener('visibilitychange', onVis);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [currentModule]);

  // Only mark this specific tab session OFFLINE when closing/unloading the tab (never on SPA navigation)
  useEffect(() => {
    const sessionId = getTabSessionId();

    const sendOffline = () => {
      const payload = JSON.stringify({
        sessionId,
        status: 'OFFLINE',
        currentModule: moduleRef.current,
      });
      try {
        if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
          const blob = new Blob([payload], { type: 'application/json' });
          navigator.sendBeacon('/api/presence/heartbeat', blob);
          return;
        }
      } catch {}
      fetch('/api/presence/heartbeat', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
        keepalive: true,
      }).catch(() => {});
    };

    window.addEventListener('pagehide', sendOffline);
    return () => {
      window.removeEventListener('pagehide', sendOffline);
    };
  }, []);

  return null;
}
