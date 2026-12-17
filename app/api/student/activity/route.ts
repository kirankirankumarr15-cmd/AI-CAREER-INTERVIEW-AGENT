import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/utils/supabase/server';
import { getAuthenticatedUser } from '@/lib/auth/serverAuth';

export const dynamic = 'force-dynamic';

const ActivitySchema = z.object({
  module: z.string().min(1).max(100),
  action: z.enum(['started', 'completed', 'abandoned']),
  durationSeconds: z.number().int().min(0).max(86400).default(0),
  score: z.number().min(0).max(100).nullable().optional(),
  metadata: z
    .object({
      topic: z.string().max(150).optional(),
      role: z.string().max(150).optional(),
      questionCount: z.number().int().min(0).max(100).optional(),
    })
    .optional()
    .default({}),
});

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient();
    const authUser = await getAuthenticatedUser();
    const { data: { user: sbUser } } = await supabase.auth.getUser();
    const user = sbUser || (authUser ? { id: authUser.id, email: authUser.email } : null);

    if (!user) {
      return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const parsed = ActivitySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid activity payload' }, { status: 400 });
    }

    try {
      await supabase.from('student_activity_events').insert({
        user_id: user.id,
        module: parsed.data.module,
        action: parsed.data.action,
        duration_seconds: parsed.data.durationSeconds,
        score: parsed.data.score ?? null,
        metadata: parsed.data.metadata,
      });
    } catch {
      // Non-blocking if migration not yet applied
    }

    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (err) {
    console.error('[/api/student/activity] Error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
