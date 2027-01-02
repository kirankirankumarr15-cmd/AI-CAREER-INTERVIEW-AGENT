import { createClient } from '@/utils/supabase/client';
import {
  getTabSessionId,
  notifyCrossTabSync,
  resetTabSessionId,
} from '@/lib/realtime/sessionClient';

/**
 * Terminates Supabase + PRISM session cookies + client store caches, marks this
 * tab session OFFLINE on the server, and notifies any open dashboards.
 */
export async function clientLogout() {
  const sessionId = getTabSessionId();

  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId }),
      keepalive: true,
    });
  } catch {}

  try {
    const supabase = createClient();
    await supabase.auth.signOut();
  } catch {}

  if (typeof document !== 'undefined') {
    const expired = 'path=/; max-age=0; SameSite=Lax';
    document.cookie = `careerpilot_session=; ${expired}`;
    document.cookie = `careerpilot_staff_demo=; ${expired}`;
    document.cookie = `careerpilot_user_id=; ${expired}`;
    document.cookie = `careerpilot_user_email=; ${expired}`;
    document.cookie = `careerpilot_user_role=; ${expired}`;
    document.cookie = `careerpilot_user_name=; ${expired}`;

    try {
      localStorage.removeItem('careerpilot_current_user');
      localStorage.removeItem('careerpilot-profile-store');
      localStorage.removeItem('careerpilot-profile-store-v2');
      localStorage.removeItem('careerpilot-practice-store');
    } catch {}

    resetTabSessionId();
    notifyCrossTabSync('presence', undefined, 'logout');
  }
}
