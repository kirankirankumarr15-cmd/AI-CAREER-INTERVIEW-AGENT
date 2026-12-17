'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

function resolveModuleName(pathname: string): string {
  if (pathname.startsWith('/interview/gd')) return 'Group Discussion';
  if (pathname.startsWith('/interview')) return 'Mock Interview';
  if (pathname.startsWith('/resume/ats')) return 'ATS Analyzer';
  if (pathname.startsWith('/resume')) return 'Resume Studio';
  if (pathname.startsWith('/practice')) return 'Practice Arena';
  if (pathname.startsWith('/learn') || pathname.startsWith('/roadmap')) return 'Learning Roadmap';
  if (pathname.startsWith('/jobs') || pathname.startsWith('/applications')) return 'Job Matching';
  if (pathname.startsWith('/documents')) return 'Documents';
  if (pathname.startsWith('/chat')) return 'Ask CareerPilot';
  return 'Dashboard';
}

export function StudentHeartbeat() {
  const pathname = usePathname() || '/dashboard';

  useEffect(() => {
    const currentModule = resolveModuleName(pathname);

    const ping = (status: 'online' | 'idle' | 'offline') => {
      fetch('/api/student/presence', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status, currentModule }),
        keepalive: status === 'offline',
      }).catch(() => {});
    };

    ping('online');
    const interval = setInterval(() => {
      ping(document.visibilityState === 'visible' ? 'online' : 'idle');
    }, 45_000);

    const onVis = () => {
      ping(document.visibilityState === 'visible' ? 'online' : 'idle');
    };
    const onHide = () => ping('offline');

    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pagehide', onHide);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pagehide', onHide);
    };
  }, [pathname]);

  return null;
}
