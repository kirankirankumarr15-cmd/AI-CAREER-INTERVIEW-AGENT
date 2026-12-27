/**
 * /api/chat/messages/route.ts
 *
 * GET - Fetch chronological messages for a conversation session
 */

import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createClient } from '@/utils/supabase/server';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const cookieStore = await cookies().catch(() => null);
    const hasSb = (cookieStore?.getAll() || []).some(
      (c) =>
        c.name.startsWith('sb-') &&
        c.name.includes('-auth-token') &&
        c.name !== 'sb-careerpilot-auth-token' &&
        Boolean(c.value && c.value.trim() !== '' && c.value !== 'demo')
    );
    if (!hasSb) {
      return NextResponse.json({ messages: [], isGuest: true });
    }

    const supabase = await createClient();
    const { data: { user }, error: authError } = await Promise.race([
      supabase.auth.getUser(),
      new Promise<{ data: { user: null }; error: Error }>((resolve) =>
        setTimeout(() => resolve({ data: { user: null }, error: new Error('timeout') }), 800)
      ),
    ]);

    if (authError || !user) {
      return NextResponse.json({ messages: [], isGuest: true });
    }

    const { searchParams } = new URL(req.url);
    const sessionId = searchParams.get('sessionId');

    if (!sessionId) {
      return NextResponse.json({ error: 'sessionId query parameter is required' }, { status: 400 });
    }

    const { data: messages, error } = await supabase
      .from('chat_messages')
      .select('id, session_id, role, content, retrieved_chunk_ids, feedback, model, latency_ms, cost_cents, tool_calls, tool_results, created_at')
      .eq('session_id', sessionId)
      .eq('user_id', user.id)
      .order('created_at', { ascending: true });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ messages: messages || [] });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Internal Server Error' },
      { status: 500 }
    );
  }
}
