import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/utils/supabase/server';
import { getAuthenticatedUser } from '@/lib/auth/serverAuth';

export const dynamic = 'force-dynamic';

const PresenceSchema = z.object({
  status: z.enum(['online', 'idle', 'offline']).default('online'),
  currentModule: z.string().min(1).max(100).default('Dashboard'),
});

const lastPingMap = new Map<string, number>();

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient();
    const authUser = await getAuthenticatedUser();
    const { data: { user: sbUser } } = await supabase.auth.getUser();
    const user = sbUser || (authUser ? { id: authUser.id, email: authUser.email } : null);

    if (!user) {
      return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 });
    }

    const now = Date.now();
    const prev = lastPingMap.get(user.id) || 0;
    if (now - prev < 5000) {
      return NextResponse.json({ ok: true, throttled: true });
    }
    lastPingMap.set(user.id, now);

    const body = await req.json().catch(() => ({}));
    const parsed = PresenceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid presence payload' }, { status: 400 });
    }

    try {
      await supabase.from('student_presence').upsert({
        user_id: user.id,
        status: parsed.data.status,
        current_module: parsed.data.currentModule,
        last_seen_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
    } catch {
      // Non-blocking if migration not yet applied
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[/api/student/presence] Error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
