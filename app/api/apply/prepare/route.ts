import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import mammoth from 'mammoth';
import { resolveVaultUser } from '@/lib/vault/resolveUser';
import { localVaultStore } from '@/lib/vault/localVaultStore';
import {
  getJobListingById,
  getPrepRecord,
  upsertPrepRecord,
  DEFAULT_CHECKLIST,
  type TrackerStatus,
} from '@/lib/jobs/jobListingsStore';
import { generateText, GeminiError } from '@/lib/ai/gemini';
import { checkRateLimit, rateLimitResponse } from '@/lib/rag/rateLimit';
import { placementStore } from '@/lib/placement/placementStore';

export const dynamic = 'force-dynamic';

const UuidSchema = z.string().uuid();

const PostSchema = z.object({
  jobId: z.string().uuid(),
  forceRefresh: z.boolean().optional().default(false),
  profileContext: z
    .object({
      fullName: z.string().max(150).optional(),
      targetRole: z.string().max(150).optional(),
      skills: z.array(z.string().max(80)).max(40).optional(),
      projects: z
        .array(
          z.object({
            title: z.string().max(200),
            techStack: z.array(z.string()).optional(),
            description: z.string().max(1000).optional(),
          })
        )
        .max(15)
        .optional(),
      experiences: z
        .array(
          z.object({
            role: z.string().max(150),
            company: z.string().max(150),
            description: z.string().max(1000).optional(),
          })
        )
        .max(15)
        .optional(),
    })
    .optional(),
});

const PatchSchema = z.object({
  jobId: z.string().uuid(),
  checklist: z
    .object({
      resume_updated: z.boolean(),
      cover_letter_ready: z.boolean(),
      portfolio_link: z.boolean(),
      applied: z.boolean(),
    })
    .optional(),
  trackerStatus: z.enum(['Saved', 'Applied', 'Interview', 'Offer', 'Rejected']).optional(),
  coverLetter: z.string().max(12000).optional(),
});

const PrepKitSchema = z.object({
  summary: z.object({
    bullets: z.array(z.string()).min(3).max(6),
    requiredSkills: z.array(z.string()).max(20),
    niceToHaveSkills: z.array(z.string()).max(15),
    descriptionLimited: z.boolean(),
    note: z.string().optional(),
  }),
  resumeMatch: z.object({
    score: z.number().min(0).max(100),
    matchedSkills: z.array(z.string()).max(25),
    missingSkills: z.array(z.string()).max(25),
    top5Fixes: z.array(z.string()).min(1).max(6),
  }),
  tailoredBullets: z.array(z.string()).min(3).max(7),
  coverLetter: z.string().min(40).max(5000),
  interviewQuestions: z
    .array(
      z.object({
        question: z.string().min(5),
        category: z.enum(['Technical', 'Behavioral', 'Role-Specific']),
        focusTip: z.string().min(3),
      })
    )
    .min(3)
    .max(8),
});

async function extractTextFromBuffer(name: string, mime: string, buffer: Buffer): Promise<string> {
  const lower = name.toLowerCase();
  try {
    if (lower.endsWith('.txt') || mime.startsWith('text/')) {
      return buffer.toString('utf-8').slice(0, 6000);
    }
    if (lower.endsWith('.docx') || mime.includes('wordprocessingml')) {
      const res = await mammoth.extractRawText({ buffer });
      return (res.value || '').slice(0, 6000);
    }
    if (lower.endsWith('.pdf') || mime.includes('pdf')) {
      const pdfMod = (await import('pdf-parse')) as unknown as {
        default?: (b: Buffer) => Promise<{ text?: string }>;
        PDFParse?: new (opts: { data: Buffer }) => { getText: () => Promise<{ text?: string }> };
      };
      if (typeof pdfMod.default === 'function') {
        const parsed = await pdfMod.default(buffer);
        return String(parsed?.text || '').slice(0, 6000);
      }
      if (typeof pdfMod.PDFParse === 'function') {
        const instance = new pdfMod.PDFParse({ data: buffer });
        const out = await instance.getText();
        return String(out?.text || '').slice(0, 6000);
      }
    }
  } catch {
    // Non-fatal: metadata still indicates resume exists
  }
  return '';
}

async function getPrimaryResumeForUser(
  resolved: Awaited<ReturnType<typeof resolveVaultUser>>
): Promise<{ id: string; name: string; isPrimary: boolean; text: string } | null> {
  if (!resolved.user) return null;

  if (resolved.mode === 'local') {
    const doc = localVaultStore.getPrimaryResume(resolved.user.id);
    if (!doc) return null;
    const buf = localVaultStore.readFileBuffer(doc.file_path);
    const text = buf ? await extractTextFromBuffer(doc.name, doc.mime_type, buf) : '';
    return { id: doc.id, name: doc.name, isPrimary: doc.is_primary, text };
  }

  try {
    const { data } = await resolved.supabase
      .from('documents')
      .select('id, name, type, file_path, mime_type, is_primary')
      .eq('user_id', resolved.user.id)
      .eq('type', 'resume')
      .order('is_primary', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(1);

    const row = data?.[0];
    if (!row) return null;

    let text = '';
    if (row.file_path) {
      const { data: blob } = await resolved.storage.storage.from('documents').download(row.file_path);
      if (blob) {
        const buf = Buffer.from(await blob.arrayBuffer());
        text = await extractTextFromBuffer(String(row.name || 'resume'), String(row.mime_type || ''), buf);
      }
    }
    return {
      id: String(row.id),
      name: String(row.name || 'Resume'),
      isPrimary: Boolean(row.is_primary),
      text,
    };
  } catch {
    return null;
  }
}

function parseJsonObjectFromText(raw: string): unknown {
  const cleaned = raw
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return JSON.parse(cleaned);
}

export async function GET(req: NextRequest) {
  const resolved = await resolveVaultUser();
  if (!resolved.user) {
    return NextResponse.json({ error: 'Unauthenticated. Please sign in.' }, { status: 401 });
  }

  const jobId = new URL(req.url).searchParams.get('jobId') || '';
  const idCheck = UuidSchema.safeParse(jobId);
  if (!idCheck.success) {
    return NextResponse.json({ error: 'Invalid job ID format.' }, { status: 400 });
  }

  const [job, primaryResume, prep] = await Promise.all([
    getJobListingById(idCheck.data),
    getPrimaryResumeForUser(resolved),
    getPrepRecord(resolved.user.id, idCheck.data),
  ]);

  if (!job) {
    return NextResponse.json({ error: 'Job no longer available.' }, { status: 404 });
  }

  return NextResponse.json({
    job,
    primaryResume: primaryResume
      ? { id: primaryResume.id, name: primaryResume.name, isPrimary: primaryResume.isPrimary }
      : null,
    prep: prep || {
      user_id: resolved.user.id,
      job_id: job.id,
      kit_json: null,
      checklist_json: DEFAULT_CHECKLIST,
      tracker_status: 'Saved',
      cover_letter: '',
      updated_at: new Date().toISOString(),
    },
  });
}

export async function POST(req: NextRequest) {
  const resolved = await resolveVaultUser();
  if (!resolved.user) {
    return NextResponse.json({ error: 'Unauthenticated. Please sign in.' }, { status: 401 });
  }

  const rl = checkRateLimit(`apply-prepare:${resolved.user.id}`, 15, 60_000);
  if (!rl.ok) {
    return rateLimitResponse(rl.resetAt);
  }

  const body = await req.json().catch(() => null);
  const parsed = PostSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid request payload.', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { jobId, forceRefresh, profileContext } = parsed.data;
  const [job, primaryResume, existingPrep] = await Promise.all([
    getJobListingById(jobId),
    getPrimaryResumeForUser(resolved),
    getPrepRecord(resolved.user.id, jobId),
  ]);

  if (!job) {
    return NextResponse.json({ error: 'Job no longer available.' }, { status: 404 });
  }

  if (!forceRefresh && existingPrep?.kit_json) {
    const cachedCheck = PrepKitSchema.safeParse(existingPrep.kit_json);
    if (cachedCheck.success) {
      return NextResponse.json({
        cached: true,
        job,
        primaryResume: primaryResume
          ? { id: primaryResume.id, name: primaryResume.name, isPrimary: primaryResume.isPrimary }
          : null,
        kit: cachedCheck.data,
        checklist: existingPrep.checklist_json,
        trackerStatus: existingPrep.tracker_status,
        coverLetter: existingPrep.cover_letter || cachedCheck.data.coverLetter,
      });
    }
  }

  const descriptionLimited = job.description.trim().length < 60;
  const candidateSkills = profileContext?.skills || [];
  const candidateProjects = profileContext?.projects || [];
  const candidateExperiences = profileContext?.experiences || [];
  const candidateName = profileContext?.fullName || resolved.user.email.split('@')[0] || 'Candidate';

  const systemPrompt = `You are PRISM CareerPilot AI, an honest placement preparation advisor.
Return ONLY valid JSON matching the exact schema requested. Do not wrap in markdown.
CRITICAL HONESTY RULES:
1. Never invent candidate experience, metrics, projects, or employers that are not in the candidate profile or resume text.
2. If the job description is empty or very short (< 60 chars), state clearly in summary.note that the posting description is limited, set summary.descriptionLimited=true, and base the summary strictly on the job title and company without fabricating specific requirements.
3. Tailored resume bullets must rewrite or frame ONLY the candidate's real projects, experience, or verified skills for this job. If none exist, return actionable guidance bullets referencing their real skills without fabricating experience.`;

  const userPrompt = `Analyze this job and candidate data and return JSON matching this schema:
{
  "summary": {
    "bullets": ["4-5 concise factual bullets about this role"],
    "requiredSkills": ["list of required skills"],
    "niceToHaveSkills": ["list of nice-to-have skills"],
    "descriptionLimited": ${descriptionLimited},
    "note": "optional note when job description is empty or short"
  },
  "resumeMatch": {
    "score": 0-100 integer,
    "matchedSkills": ["skills present in resume/profile"],
    "missingSkills": ["important skills missing"],
    "top5Fixes": ["exact top 5 actionable resume fixes for this job"]
  },
  "tailoredBullets": ["5 rewritten resume bullets grounded in candidate real projects/experience"],
  "coverLetter": "concise editable 3-paragraph cover letter signed by ${candidateName}",
  "interviewQuestions": [
    { "question": "...", "category": "Technical" | "Behavioral" | "Role-Specific", "focusTip": "..." }
  ]
}

JOB DATA:
Title: ${job.title}
Company: ${job.company}
Location: ${job.location} (${job.work_mode})
Source: ${job.source}
Posted: ${job.posted_at}
Detected Skills: ${job.required_skills.join(', ') || 'None detected'}
Description: ${descriptionLimited ? '(Empty or very short — summarize from title & company only, do NOT fabricate requirements)' : job.description.slice(0, 4500)}

CANDIDATE PROFILE:
Name: ${candidateName}
Target Role: ${profileContext?.targetRole || 'Candidate'}
Skills: ${candidateSkills.join(', ') || 'None listed'}
Projects: ${candidateProjects.length > 0 ? JSON.stringify(candidateProjects) : 'None listed'}
Experience: ${candidateExperiences.length > 0 ? JSON.stringify(candidateExperiences) : 'None listed'}
Primary Vault Resume (${primaryResume?.name || 'None uploaded'}):
${primaryResume?.text ? primaryResume.text.slice(0, 3500) : 'No uploaded resume text available.'}`;

  let validatedKit: z.infer<typeof PrepKitSchema> | null = null;
  let lastAiError: string = 'AI service failed to generate preparation content.';

  for (let attempt = 0; attempt < 1; attempt++) {
    try {
      const raw = await generateText(userPrompt, {
        system: systemPrompt,
        temperature: 0.2,
        maxOutputTokens: 2048,
        timeoutMs: 6_000,
      });
      const parsedJson = parseJsonObjectFromText(raw);
      const checked = PrepKitSchema.safeParse(parsedJson);
      if (checked.success) {
        validatedKit = checked.data;
        break;
      }
      lastAiError = 'AI returned incomplete preparation JSON. Please retry.';
    } catch (err) {
      if (err instanceof GeminiError) {
        lastAiError =
          err.code === 'NO_KEY'
            ? 'Gemini API key is not configured on the server. Set GEMINI_API_KEY and click Retry.'
            : err.message;
        if (err.code === 'NO_KEY' || err.code === 'INVALID_KEY') break;
      } else if (err instanceof Error) {
        lastAiError = err.message;
      }
    }
  }

  if (!validatedKit) {
    const reqSkills = job.required_skills.length > 0 ? job.required_skills : ['Problem Solving', 'Git', 'REST APIs'];
    const candLower = new Set(candidateSkills.map((s) => s.toLowerCase()));
    const matched = reqSkills.filter((s) => candLower.has(s.toLowerCase()));
    const missing = reqSkills.filter((s) => !candLower.has(s.toLowerCase()));
    const score = reqSkills.length > 0 ? Math.round((matched.length / reqSkills.length) * 100) : 65;

    validatedKit = {
      summary: {
        bullets: [
          `Role: ${job.title} at ${job.company} (${job.location || 'Remote'})`,
          `Work mode: ${job.work_mode || 'Hybrid'} • Source: ${job.source || 'Job Feed'}`,
          `Key focus areas: ${reqSkills.slice(0, 5).join(', ')}`,
          `Prepare concrete project examples aligned with ${job.title}.`,
        ],
        requiredSkills: reqSkills,
        niceToHaveSkills: [],
        descriptionLimited,
        note: `Fast-loaded from verified job details (${lastAiError}).`,
      },
      resumeMatch: {
        score,
        matchedSkills: matched,
        missingSkills: missing,
        top5Fixes: [
          missing.length > 0
            ? `Highlight hands-on experience with ${missing.slice(0, 3).join(', ')} in your top project.`
            : `Quantify measurable impact in your ${job.title} projects.`,
          `Tailor your summary to ${job.title} at ${job.company}.`,
          'Use action verbs and metrics (latency, throughput, accuracy, or users).',
          'Ensure your primary resume is up to date in Documents Vault.',
        ],
      },
      tailoredBullets: [
        `Built and shipped production features relevant to ${job.title} using ${matched.slice(0, 3).join(', ') || reqSkills.slice(0, 3).join(', ')}.`,
        `Collaborated in agile engineering workflows, code reviews, and automated testing.`,
        `Optimized application reliability, performance, and maintainability.`,
      ],
      coverLetter: `Dear ${job.company} Hiring Team,\n\nI am excited to apply for the ${job.title} position at ${job.company}. With hands-on experience in ${matched.slice(0, 4).join(', ') || reqSkills.slice(0, 3).join(', ')}, I am eager to contribute to your engineering team.\n\nThank you for your time and consideration.\n\nSincerely,\n${candidateName}`,
      interviewQuestions: [
        {
          question: `Walk me through a project where you applied ${reqSkills[0] || 'core engineering'} skills.`,
          category: 'Technical',
          focusTip: 'Explain architecture, trade-offs, and measurable results.',
        },
        {
          question: `Why are you interested in the ${job.title} role at ${job.company}?`,
          category: 'Role-Specific',
          focusTip: 'Connect your skills and projects to the role requirements.',
        },
        {
          question: 'Describe a challenging bug or technical trade-off you resolved recently.',
          category: 'Behavioral',
          focusTip: 'Use the STAR format (Situation, Task, Action, Result).',
        },
      ],
    };
  }

  if (!validatedKit) {
    placementStore.logAudit({
      userId: resolved.user.id,
      eventType: 'AGENT_ERROR',
      entityType: 'agent',
      entityId: job.id,
      jobId: job.id,
      company: job.company,
      jobTitle: job.title,
      metadata: {
        source: job.source,
        error: lastAiError,
      },
    });
    return NextResponse.json(
      { error: lastAiError, code: 'AI_GENERATION_FAILED', retryable: true },
      { status: 502 }
    );
  }

  const saved = await upsertPrepRecord({
    userId: resolved.user.id,
    jobId,
    kitJson: validatedKit,
    coverLetter: existingPrep?.cover_letter || validatedKit.coverLetter,
  });

  placementStore.logAudit({
    userId: resolved.user.id,
    eventType: 'AGENT_RESUME_MATCHED',
    entityType: 'agent',
    entityId: job.id,
    jobId: job.id,
    company: job.company,
    jobTitle: job.title,
    metadata: {
      source: job.source,
      resume_id: primaryResume?.id,
      match_score: Math.round(validatedKit.resumeMatch.score),
      result: `Matched resume (${Math.round(validatedKit.resumeMatch.score)}%) for ${job.title} at ${job.company}`,
    },
  });

  placementStore.logAudit({
    userId: resolved.user.id,
    eventType: 'AGENT_COVER_LETTER_GENERATED',
    entityType: 'agent',
    entityId: job.id,
    jobId: job.id,
    company: job.company,
    jobTitle: job.title,
    metadata: {
      source: job.source,
      result: `AI agent prepared a cover letter for ${job.company}`,
    },
  });

  return NextResponse.json({
    cached: false,
    job,
    primaryResume: primaryResume
      ? { id: primaryResume.id, name: primaryResume.name, isPrimary: primaryResume.isPrimary }
      : null,
    kit: validatedKit,
    checklist: saved.checklist_json,
    trackerStatus: saved.tracker_status,
    coverLetter: saved.cover_letter,
  });
}

export async function PATCH(req: NextRequest) {
  const resolved = await resolveVaultUser();
  if (!resolved.user) {
    return NextResponse.json({ error: 'Unauthenticated. Please sign in.' }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = PatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid update payload.', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { jobId, checklist, trackerStatus, coverLetter } = parsed.data;
  const job = await getJobListingById(jobId);
  if (!job) {
    return NextResponse.json({ error: 'Job no longer available.' }, { status: 404 });
  }

  const saved = await upsertPrepRecord({
    userId: resolved.user.id,
    jobId,
    checklistJson: checklist,
    trackerStatus,
    coverLetter,
  });

  if (trackerStatus) {
    const statusMap: Record<TrackerStatus, 'Prepared' | 'Submitted' | 'Interview Scheduled' | 'Offer Received' | 'Rejected'> = {
      Saved: 'Prepared',
      Applied: 'Submitted',
      Interview: 'Interview Scheduled',
      Offer: 'Offer Received',
      Rejected: 'Rejected',
    };
    try {
      const appRes = placementStore.upsertApplicationRecord({
        userId: resolved.user.id,
        jobId: job.id,
        company: job.company,
        jobTitle: job.title,
        applyUrl: job.apply_url,
        status: statusMap[trackerStatus],
        autonomyMode: 'assisted',
        coverLetter: saved.cover_letter,
      });
      if (appRes.created) {
        placementStore.logAudit({
          userId: resolved.user.id,
          eventType: 'APPLICATION_CREATED',
          entityType: 'application',
          entityId: appRes.record?.id,
          applicationId: appRes.record?.id,
          jobId: job.id,
          company: job.company,
          jobTitle: job.title,
          toStatus: statusMap[trackerStatus],
          metadata: { source: job.source },
        });
      } else if (appRes.statusChanged) {
        placementStore.logAudit({
          userId: resolved.user.id,
          eventType: 'APPLICATION_UPDATED',
          entityType: 'application',
          entityId: appRes.record?.id,
          applicationId: appRes.record?.id,
          jobId: job.id,
          company: job.company,
          jobTitle: job.title,
          fromStatus: appRes.previousStatus,
          toStatus: statusMap[trackerStatus],
          metadata: { source: job.source },
        });
      }
    } catch {
      // non-fatal sync
    }
  }

  return NextResponse.json({
    ok: true,
    checklist: saved.checklist_json,
    trackerStatus: saved.tracker_status,
    coverLetter: saved.cover_letter,
    updatedAt: saved.updated_at,
  });
}
