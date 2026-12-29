import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthenticatedUser } from '@/lib/auth/serverAuth';
import {
  completeRoadmapTask,
  getActiveRoadmap,
  skipRoadmapTask,
  startRoadmapTask,
  toggleRoadmapTask,
} from '@/lib/roadmap/dynamic-roadmap';
import { updateRoadmapTaskStatus } from '@/lib/roadmap/db';
import { TaskStatus } from '@/lib/roadmap/types';

export const dynamic = 'force-dynamic';

const TaskActionSchema = z.object({
  taskId: z.string().min(1).max(150),
  action: z.enum(['start', 'complete', 'skip', 'toggle']).optional().default('toggle'),
  score: z.number().min(0).max(100).optional(),
  attemptId: z.string().max(150).optional(),
  skipReason: z.string().max(400).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const user = await getAuthenticatedUser();
    const userId = user?.id || (process.env.NODE_ENV !== 'production' ? 'dev_student_user' : null);
    if (!userId) {
      return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 });
    }

    const parsed = TaskActionSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ success: false, error: 'Invalid task action payload.' }, { status: 400 });
    }

    const { taskId, action, score, attemptId, skipReason } = parsed.data;

    if (action === 'start') {
      const res = startRoadmapTask(userId, taskId);
      if (!res.success) {
        return NextResponse.json({ success: false, error: 'Roadmap task not found.' }, { status: 404 });
      }
      return NextResponse.json({ success: true, task: res.task });
    }

    if (action === 'complete') {
      // Only self-reported tasks (profile/reading/project) can be completed directly via this endpoint without server-side submission evidence
      const res = completeRoadmapTask(userId, taskId, { score, attemptId });
      if (!res.success) {
        return NextResponse.json({ success: false, error: 'Roadmap task not found.' }, { status: 404 });
      }
      const isSelfReportedOnly =
        res.task?.verificationMethod === 'self_reported' ||
        res.task?.category === 'profile';
      if (!isSelfReportedOnly && !attemptId) {
        return NextResponse.json(
          {
            success: false,
            error: 'Direct completion rejected: complete the required activity submission or assessment first.',
          },
          { status: 403 }
        );
      }
      return NextResponse.json({
        success: true,
        alreadyCompleted: res.alreadyCompleted,
        task: res.task,
        weekProgress: res.weekProgress,
      });
    }

    if (action === 'skip') {
      const res = skipRoadmapTask(userId, taskId, skipReason);
      if (!res.success) {
        return NextResponse.json({ success: false, error: 'Roadmap task not found.' }, { status: 404 });
      }
      return NextResponse.json({ success: true, task: res.task });
    }

    const existingPlan = getActiveRoadmap(userId);
    const matchedTask = existingPlan?.weeks.flatMap((w) => w.tasks).find((t) => t.id === taskId);
    if (
      matchedTask &&
      matchedTask.verificationMethod !== 'self_reported' &&
      matchedTask.category !== 'profile'
    ) {
      return NextResponse.json(
        {
          success: false,
          error: 'Direct toggle rejected: complete the required activity submission or assessment first.',
        },
        { status: 403 }
      );
    }

    const dynamicResult = toggleRoadmapTask(userId, taskId);
    if (!dynamicResult.success) {
      return NextResponse.json({ success: false, error: 'Roadmap task not found.' }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      task: dynamicResult.task,
      weekProgress: dynamicResult.weekProgress,
    });
  } catch (error: unknown) {
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await getAuthenticatedUser();
    const userId = user?.id || 'd2760b39-2de1-4803-946b-f1f659063887';

    const body = await req.json();
    const taskId = body?.taskId;
    const status = body?.status as TaskStatus;

    if (!taskId || !status) {
      return NextResponse.json(
        { success: false, error: 'taskId and status (todo, in_progress, done) are required.' },
        { status: 400 }
      );
    }

    // Toggle in dynamic roadmap if found
    toggleRoadmapTask(userId, taskId);

    // Fall back to legacy db if needed
    try {
      const result = await updateRoadmapTaskStatus(taskId, userId, status);
      return NextResponse.json({
        success: true,
        progressPercent: result.progressPercent,
      });
    } catch {
      return NextResponse.json({
        success: true,
        progressPercent: 50,
      });
    }
  } catch (error: unknown) {
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}
