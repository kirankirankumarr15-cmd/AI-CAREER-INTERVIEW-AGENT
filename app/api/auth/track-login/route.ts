import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createClient } from '@/utils/supabase/server';
import { nodeDb } from '@/lib/db/nodeDb';

export const dynamic = 'force-dynamic';

const STAFF_EMAILS = new Set(['hod@pesitm.edu.in', 'admin@pesitm.edu.in']);

export async function POST() {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.getUser();

    if (!error && data.user) {
      const email = data.user.email || '';
      const { data: membership } = await supabase
        .from('organization_members')
        .select('role')
        .eq('user_id', data.user.id)
        .eq('is_active', true)
        .maybeSingle();
      nodeDb.syncUser({
        id: data.user.id,
        email,
        fullName: String(data.user.user_metadata?.full_name || email.split('@')[0] || 'Student'),
        role: membership?.role || (STAFF_EMAILS.has(email.toLowerCase()) ? 'tpo' : 'student'),
      });
      return NextResponse.json({ success: true });
    }

    if (process.env.NODE_ENV === 'production') {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }

    const cookieStore = await cookies();
    const userId = cookieStore.get('careerpilot_user_id')?.value;
    const email = cookieStore.get('careerpilot_user_email')?.value;
    if (cookieStore.get('careerpilot_session')?.value !== 'active' || !userId || !email) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }

    const normalizedEmail = decodeURIComponent(email).toLowerCase();
    nodeDb.syncUser({
      id: decodeURIComponent(userId),
      email: normalizedEmail,
      fullName: decodeURIComponent(cookieStore.get('careerpilot_user_name')?.value || normalizedEmail.split('@')[0]),
      role: STAFF_EMAILS.has(normalizedEmail) ? 'tpo' : 'student',
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('[auth/track-login] Failed to record login:', error);
    return NextResponse.json({ error: 'Unable to record login activity.' }, { status: 500 });
  }
}
