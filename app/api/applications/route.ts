import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { resolveVaultUser } from '@/lib/vault/resolveUser';
import { getAuthenticatedUser } from '@/lib/auth/serverAuth';
import { placementStore, type ApplicationStatus, type AutonomyMode } from '@/lib/placement/placementStore';

export const dynamic = 'force-dynamic';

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
  jobId: z.string().max(200).optional(),
  company: z.string().min(1).max(200).optional(),
  jobTitle: z.string().min(1).max(300).optional(),
  applyUrl: z.string().max(1200).optional(),
  source: z.string().max(120).optional(),
  idempotencyKey: z.string().max(200).optional(),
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

// Short-window idempotency cache to absorb accidental rapid double-clicks
const recentIdempotencyHits = new Map<string, { expiresAt: number; payload: Record<string, any> }>();

async function resolveCurrentUserId(): Promise<string | null> {
  const vault = await resolveVaultUser();
  if (vault.user?.id) return vault.user.id;
  const auth = await getAuthenticatedUser();
  return auth?.id || null;
}

export async function GET(req: NextRequest) {
  const userId = await resolveCurrentUserId();
  if (!userId) {
    return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const filter = (searchParams.get('auditFilter') || 'all') as 'all' | 'applications' | 'agent' | 'errors';
  const q = searchParams.get('auditQ') || '';
  const limit = Number(searchParams.get('auditLimit') || 20);
  const offset = Number(searchParams.get('auditOffset') || 0);

  const auditPage = placementStore.listAuditLogs(userId, { filter, q, limit, offset });

  return NextResponse.json({
    applications: placementStore.listApplications(userId),
    automationRules: placementStore.getAutomationRules(userId),
    auditLogs: auditPage.events,
    auditEvents: auditPage.events,
    auditTotal: auditPage.total,
    auditHasMore: auditPage.hasMore,
  });
}

export async function POST(req: NextRequest) {
  try {
    const userId = await resolveCurrentUserId();
    if (!userId) {
      return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 });
    }

    const body = await req.json();
    const parsed = CreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid request', details: parsed.error.flatten() }, { status: 400 });
    }

    if (parsed.data.action === 'save_rules' && parsed.data.rules) {
      const savedRules = placementStore.saveAutomationRules({
        userId,
        ...parsed.data.rules,
      });
      placementStore.logAudit({
        userId,
        eventType: 'AUTOMATION_RULES_UPDATED',
        entityType: 'agent',
        metadata: {
          result: `Updated autonomy mode to ${parsed.data.rules.autonomyMode} (max ${parsed.data.rules.maxApplications}/run)`,
        },
      });
      return NextResponse.json({ ok: true, automationRules: savedRules });
    }

    if (!parsed.data.company || !parsed.data.jobTitle) {
      return NextResponse.json({ error: 'company and jobTitle are required' }, { status: 400 });
    }

    const headerKey = req.headers.get('idempotency-key')?.trim();
    const rawKey =
      parsed.data.idempotencyKey ||
      headerKey ||
      (parsed.data.jobId ? `${userId}:${parsed.data.jobId}:${parsed.data.status}` : '');

    if (rawKey) {
      const cached = recentIdempotencyHits.get(rawKey);
      if (cached && cached.expiresAt > Date.now()) {
        return NextResponse.json({ ...cached.payload, idempotentHit: true });
      }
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

    if (res.created) {
      placementStore.logAudit({
        userId,
        eventType: 'APPLICATION_CREATED',
        entityType: 'application',
        entityId: res.record?.id,
        applicationId: res.record?.id,
        jobId: parsed.data.jobId || res.record?.job_id || null,
        company: parsed.data.company,
        jobTitle: parsed.data.jobTitle,
        toStatus: parsed.data.status,
        metadata: {
          source: parsed.data.source || 'Apply for Jobs',
        },
      });
    } else if (res.statusChanged) {
      placementStore.logAudit({
        userId,
        eventType: 'APPLICATION_UPDATED',
        entityType: 'application',
        entityId: res.record?.id,
        applicationId: res.record?.id,
        jobId: parsed.data.jobId || res.record?.job_id || null,
        company: parsed.data.company,
        jobTitle: parsed.data.jobTitle,
        fromStatus: res.previousStatus,
        toStatus: parsed.data.status,
        metadata: {
          source: parsed.data.source || 'Apply for Jobs',
        },
      });
    }

    const responsePayload = { ok: true, ...res };
    if (rawKey) {
      recentIdempotencyHits.set(rawKey, {
        expiresAt: Date.now() + 15_000,
        payload: responsePayload,
      });
    }

    return NextResponse.json(responsePayload);
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to save application' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const userId = await resolveCurrentUserId();
    if (!userId) {
      return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 });
    }

    const body = await req.json();
    const id = String(body.id || '');
    const status = body.status as ApplicationStatus;
    if (!id || !STATUS_VALUES.includes(status)) {
      return NextResponse.json({ error: 'Valid id and status are required' }, { status: 400 });
    }

    const res = placementStore.updateApplicationStatus(
      id,
      userId,
      status,
      typeof body.notes === 'string' ? body.notes : undefined
    );

    if (!res.application) {
      return NextResponse.json({ error: 'Application not found' }, { status: 404 });
    }

    if (res.statusChanged) {
      placementStore.logAudit({
        userId,
        eventType: 'APPLICATION_UPDATED',
        entityType: 'application',
        entityId: id,
        applicationId: id,
        jobId: res.application.job_id || null,
        company: res.application.company,
        jobTitle: res.application.job_title,
        fromStatus: res.previousStatus,
        toStatus: status,
        metadata: {
          result: status === 'Submitted' ? 'Marked as submitted by candidate' : undefined,
        },
      });
    }

    return NextResponse.json({ ok: true, application: res.application, statusChanged: res.statusChanged });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to update status' }, { status: 500 });
  }
}
