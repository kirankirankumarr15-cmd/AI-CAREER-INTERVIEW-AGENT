import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthenticatedUser } from '@/lib/auth/serverAuth';
import { createClient } from '@/utils/supabase/server';
import { getStudyPlanWithProgress, toggleStudyPlanDay } from '@/lib/practice/practiceStoreServer';

export const dynamic = 'force-dynamic';

const ToggleSchema = z.object({
  category: z.string().min(1).max(60),
  planId: z.string().min(1).max(120),
  dayNumber: z.number().int().min(1).max(30),
  completed: z.boolean(),
});

export async function GET(req: NextRequest) {
  try {
    const user = await getAuthenticatedUser();
    const { searchParams } = new URL(req.url);
    const category = searchParams.get('category') || 'oop';
    const data = getStudyPlanWithProgress(category, user?.id || null);

    return NextResponse.json({
      success: true,
      ...data,
    });
  } catch (err) {
    console.error('Error loading study plan:', err);
    return NextResponse.json(
      { success: false, error: 'Failed to load study plan.' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: 'Please sign in to save study plan progress.' },
        { status: 401 }
      );
    }

    const parsed = ToggleSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: 'Invalid study plan payload.' },
        { status: 400 }
      );
    }

    const completedDays = toggleStudyPlanDay({
      userId: user.id,
      planId: parsed.data.planId,
      dayNumber: parsed.data.dayNumber,
      completed: parsed.data.completed,
    });

    // Best-effort Supabase sync
    try {
      const supabase = await createClient();
      await supabase.from('user_study_plan_progress').upsert(
        {
          user_id: user.id,
          plan_id: parsed.data.planId,
          day_number: parsed.data.dayNumber,
          completed: parsed.data.completed,
          completed_at: parsed.data.completed ? new Date().toISOString() : null,
        },
        { onConflict: 'user_id,plan_id,day_number' }
      );
    } catch {}

    const refreshed = getStudyPlanWithProgress(parsed.data.category, user.id);

    return NextResponse.json({
      success: true,
      completedDays,
      recommendedDayNumbers: refreshed.recommendedDayNumbers,
      weakSubtopics: refreshed.weakSubtopics,
    });
  } catch (err) {
    console.error('Error saving study plan progress:', err);
    return NextResponse.json(
      { success: false, error: 'Failed to save study plan progress.' },
      { status: 500 }
    );
  }
}
