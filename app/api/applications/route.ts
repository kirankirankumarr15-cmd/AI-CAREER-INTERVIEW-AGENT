import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthenticatedUser } from '@/lib/auth/serverAuth';
import { placementStore, type ApplicationStatus, type AutonomyMode } from '@/lib/placement/placementStore';

const STATUS_VALUES = [
  'Discovered',
  'Analysed',
  'Eligible',
  'Recommended',
  'Prepared',
  'Awaiting Approval',
  'Submitted',
  'Submission Failed',
  'Under Review',
  'Assessment Received',
  'Interview Scheduled',
  'Rejected',
  'Selected',
  'Offer Received',
] as const;

const CreateSchema = z.object({
  action: z.enum(['prepare', 'save_rules']).optional().default('prepare'),
  jobId: z.string().optional(),
  company: z.string().min(1).optional(),
  jobTitle: z.string().min(1).optional(),
  applyUrl: z.string().optional(),
  status: z.enum(STATUS_VALUES).optional().default('Prepared'),
  autonomyMode: z.enum(['assisted', 'approval', 'pre_authorised']).optional().default('approval'),
  coverLetter: z.string().optional(),
  notes: z.string().optional(),
  rules: z
    .object({
      autonomyMode: z.enum(['assisted', 'approval', 'pre_authorised']),
      maxApplications: z.number().int().min(1).max(100),
      allowedRoles: z.array(z.string()),
      preferredCities: z.array(z.string()),
      minMatchScore: z.number().int().min(0).max(100),
    })
    .optional(),
});

export async function GET() {
  const authUser = await getAuthenticatedUser();
  const userId = authUser?.id || 'student-demo';

  return NextResponse.json({
    applications: placementStore.listApplications(userId),
    automationRules: placementStore.getAutomationRules(userId),
    auditLogs: placementStore.listAuditLogs(userId, 40),
  });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = CreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid request', details: parsed.error.flatten() }, { status: 400 });
    }

    const authUser = await getAuthenticatedUser();
    const userId = authUser?.id || 'student-demo';

    if (parsed.data.action === 'save_rules' && parsed.data.rules) {
      const savedRules = placementStore.saveAutomationRules({
        userId,
        ...parsed.data.rules,
      });
      placementStore.logAudit({
        userId,
        action: 'AUTOMATION_RULES_UPDATED',
        details: savedRules,
      });
      return NextResponse.json({ ok: true, automationRules: savedRules });
    }

    if (!parsed.data.company || !parsed.data.jobTitle) {
      return NextResponse.json({ error: 'company and jobTitle are required' }, { status: 400 });
    }

    const res = placementStore.upsertApplicationRecord({
      userId,
      jobId: parsed.data.jobId,
      company: parsed.data.company,
      jobTitle: parsed.data.jobTitle,
      applyUrl: parsed.data.applyUrl || '',
      status: parsed.data.status as ApplicationStatus,
      autonomyMode: parsed.data.autonomyMode as AutonomyMode,
      coverLetter: parsed.data.coverLetter,
      notes: parsed.data.notes,
    });

    placementStore.logAudit({
      userId,
      applicationId: res.record?.id,
      action: res.duplicate ? 'APPLICATION_UPDATED' : 'APPLICATION_CREATED',
      details: { company: parsed.data.company, role: parsed.data.jobTitle, status: parsed.data.status },
    });

    return NextResponse.json({ ok: true, ...res });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to save application' }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    const id = String(body.id || '');
    const status = body.status as ApplicationStatus;
    if (!id || !STATUS_VALUES.includes(status)) {
      return NextResponse.json({ error: 'Valid id and status are required' }, { status: 400 });
    }

    const authUser = await getAuthenticatedUser();
    const userId = authUser?.id || 'student-demo';

    const updated = placementStore.updateApplicationStatus(id, userId, status, typeof body.notes === 'string' ? body.notes : undefined);
    placementStore.logAudit({
      userId,
      applicationId: id,
      action: status === 'Submitted' ? 'APPLICATION_APPROVED_AND_MARKED_SUBMITTED' : 'APPLICATION_STATUS_UPDATED',
      details: { status, notes: body.notes },
    });

    return NextResponse.json({ ok: true, application: updated });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to update status' }, { status: 500 });
  }
}
