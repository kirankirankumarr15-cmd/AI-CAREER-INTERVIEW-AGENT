import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthenticatedUser } from '@/lib/auth/serverAuth';
import { runAutonomousPlacementAgent } from '@/lib/placement/autonomousAgent';
import { placementStore } from '@/lib/placement/placementStore';

export const runtime = 'nodejs';
export const maxDuration = 120;

const RunSchema = z.object({
  instruction: z.string().min(4).max(1000),
  autonomyMode: z.enum(['assisted', 'approval', 'pre_authorised']).optional(),
  student: z
    .object({
      fullName: z.string().optional(),
      email: z.string().optional(),
      college: z.string().optional(),
      branch: z.string().optional(),
      cgpa: z.number().optional(),
      graduationYear: z.number().optional(),
      backlogs: z.number().optional(),
      skills: z.array(z.string()).default([]),
      preferredLocations: z.array(z.string()).default([]),
      targetRoles: z.array(z.string()).default([]),
      projectsCount: z.number().optional(),
      internshipsCount: z.number().optional(),
      topProject: z.string().optional(),
    })
    .optional(),
});

export async function GET() {
  const authUser = await getAuthenticatedUser();
  const userId = authUser?.id || 'student-demo';
  return NextResponse.json({
    tasks: placementStore.listAgentTasks(userId, 20),
    auditLogs: placementStore.listAuditLogs(userId, { limit: 30 }).events,
  });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = RunSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid agent request', details: parsed.error.flatten() }, { status: 400 });
    }

    const authUser = await getAuthenticatedUser();
    const userId = authUser?.id || 'student-demo';

    const result = await runAutonomousPlacementAgent({
      userId,
      instruction: parsed.data.instruction,
      autonomyMode: parsed.data.autonomyMode,
      student: {
        fullName: parsed.data.student?.fullName || authUser?.fullName || 'Student',
        email: parsed.data.student?.email || authUser?.email,
        college: parsed.data.student?.college,
        branch: parsed.data.student?.branch,
        cgpa: parsed.data.student?.cgpa,
        graduationYear: parsed.data.student?.graduationYear,
        backlogs: parsed.data.student?.backlogs,
        skills: parsed.data.student?.skills || [],
        preferredLocations: parsed.data.student?.preferredLocations || [],
        targetRoles: parsed.data.student?.targetRoles || [],
        projectsCount: parsed.data.student?.projectsCount,
        internshipsCount: parsed.data.student?.internshipsCount,
        topProject: parsed.data.student?.topProject,
      },
    });

    return NextResponse.json({ ok: true, ...result });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Agent run failed' }, { status: 500 });
  }
}
