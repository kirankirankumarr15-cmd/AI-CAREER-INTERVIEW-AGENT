import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthenticatedUser } from '@/lib/auth/serverAuth';
import { autosavePackAttempt } from '@/lib/practice/packs/packEngineServer';

export const dynamic = 'force-dynamic';

const AutosaveSchema = z.object({
  attemptId: z.string().min(1).max(120),
  activeSectionIndex: z.number().int().min(0).max(20).optional(),
  tabSwitchIncrement: z.boolean().optional(),
  answers: z
    .record(
      z.string(),
      z.object({
        questionId: z.string().max(120).optional(),
        selectedOption: z.string().max(5000).nullable().optional(),
        isMarkedReview: z.boolean().optional(),
        isVisited: z.boolean().optional(),
        timeSpentSecs: z.number().int().min(0).max(14400).optional(),
      })
    )
    .optional(),
});

export async function POST(req: NextRequest) {
  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }

    const parsed = AutosaveSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid autosave payload.' }, { status: 400 });
    }

    const res = autosavePackAttempt({
      attemptId: parsed.data.attemptId,
      userId: user.id,
      activeSectionIndex: parsed.data.activeSectionIndex,
      tabSwitchIncrement: parsed.data.tabSwitchIncrement ? 1 : 0,
      answers: parsed.data.answers as Record<string, { questionId: string; selectedOption?: string | null; isMarkedReview?: boolean; isVisited?: boolean; timeSpentSecs?: number }>,
    });

    if ('status' in res && res.status === 410) {
      return NextResponse.json(
        { expired: true, evaluation: res.evaluation, error: 'Deadline elapsed; test auto-submitted.' },
        { status: 410 }
      );
    }
    if ('error' in res && res.error) {
      return NextResponse.json({ error: res.error }, { status: res.status || 400 });
    }

    return NextResponse.json(res);
  } catch (err) {
    console.error('Pack autosave error:', err);
    return NextResponse.json({ error: 'Failed to autosave progress.' }, { status: 500 });
  }
}
