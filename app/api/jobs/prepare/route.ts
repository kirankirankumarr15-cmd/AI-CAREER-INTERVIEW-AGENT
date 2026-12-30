import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/utils/supabase/server';
import { getAuthenticatedUser } from '@/lib/auth/serverAuth';
import { generateCompanyPrep } from '@/lib/jobs/companyPrepEngine';

export const dynamic = 'force-dynamic';

const PrepareSchema = z.object({
  id: z.string().min(1).max(200),
  title: z.string().min(1).max(300),
  company: z.string().min(1).max(200),
  location: z.string().max(200).optional().default(''),
  source: z.string().max(120).optional().default(''),
  applyUrl: z.string().max(1000).optional().default(''),
  description: z.string().max(20000).optional().default(''),
  requiredSkills: z.array(z.string()).optional().default([]),
  studentSkills: z.array(z.string()).optional().default([]),
  studentProjects: z.array(z.string()).optional().default([]),
  studentName: z.string().max(120).optional().default('Candidate'),
  forceRefresh: z.boolean().optional().default(false),
});

const memoryKitCache = new Map<string, { snapshot: any; kit: any; cacheKey: string }>();

function makeCacheKey(userId: string, jobId: string, company: string, title: string) {
  return `${userId}::${jobId}::${company.trim().toLowerCase()}::${title.trim().toLowerCase()}`;
}

function buildDeterministicKit(input: z.infer<typeof PrepareSchema>) {
  const jdLower = (input.description || '').toLowerCase();
  const reqSkills = input.requiredSkills.length > 0
    ? input.requiredSkills
    : ['JavaScript', 'TypeScript', 'React', 'Node.js', 'SQL', 'Git', 'REST APIs', 'Problem Solving'].filter(
        (s) => jdLower.includes(s.toLowerCase()) || input.title.toLowerCase().includes(s.toLowerCase())
      );

  const effectiveSkills = reqSkills.length > 0 ? reqSkills : ['Data Structures', 'Problem Solving', 'Git', 'SQL'];
  const studentLower = input.studentSkills.map((s) => s.toLowerCase());
  const matched = effectiveSkills.filter((s) => studentLower.some((st) => st.includes(s.toLowerCase()) || s.toLowerCase().includes(st)));
  const missing = effectiveSkills.filter((s) => !matched.includes(s));
  const matchPct = Math.round((matched.length / Math.max(1, effectiveSkills.length)) * 100);

  return {
    overview: {
      companySummary: `${input.company} is hiring for ${input.title}${input.location ? ` (${input.location})` : ''}. Verify additional company details on the official career page.`,
      roleSummary: input.description
        ? input.description.slice(0, 320) + (input.description.length > 320 ? '...' : '')
        : `Entry-level / ${input.title} role at ${input.company}. No full description was provided by the feed.`,
      requiredSkills: effectiveSkills,
      matchedSkills: matched,
      missingSkills: missing,
      matchScore: matchPct,
      matchReason: `Matches ${matched.length} of ${effectiveSkills.length} key skills`,
    },
    interviewPrep: {
      technicalQuestions: [
        `Walk me through a project where you used ${effectiveSkills[0] || 'your core tech stack'} to solve a real problem.`,
        `How would you debug a performance or API bottleneck in a ${input.title} application?`,
        `Explain the trade-offs you made in your most recent project's architecture.`,
      ],
      hrQuestions: [
        `Why are you interested in joining ${input.company} as a ${input.title}?`,
        'Tell me about a time you learned a new technology quickly under a deadline.',
      ],
    },
    companyPrep: {
      note: 'Verify on the company website — only details from the job posting are shown.',
      questionsToAsk: [
        `What does a typical first 90 days look like for a ${input.title} at ${input.company}?`,
        'How does the team handle code reviews, mentorship, and onboarding for freshers?',
      ],
    },
    studyPlan: {
      focusSkills: missing.length > 0 ? missing : effectiveSkills.slice(0, 3),
    },
    apply: {
      coverLetter: `Dear ${input.company} Hiring Team,\n\nI am excited to apply for the ${input.title} position. With hands-on project experience in ${matched.slice(0, 4).join(', ') || 'software development'}, I am eager to contribute to your engineering team and learn quickly.\n\nThank you for your time and consideration.\n\nSincerely,\n${input.studentName}`,
      screeningDraft: `I have built projects using ${matched.slice(0, 3).join(', ') || 'modern web technologies'} and am available to start as required.`,
    },
  };
}

export async function GET(req: NextRequest) {
  try {
    const supabase = await createClient();
    const authUser = await getAuthenticatedUser();
    const { data: { user: sbUser } } = await supabase.auth.getUser();
    const user = sbUser || (authUser ? { id: authUser.id, email: authUser.email } : null);
    if (!user) return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 });

    const jobId = new URL(req.url).searchParams.get('jobId');
    if (!jobId) return NextResponse.json({ error: 'jobId is required' }, { status: 400 });

    const mem = memoryKitCache.get(`${user.id}:${jobId}`);
    if (mem) {
      if (!mem.kit?.companyPrep?.questionBank && mem.snapshot) {
        mem.kit.companyPrep = await generateCompanyPrep({
          jobId,
          title: mem.snapshot.title,
          company: mem.snapshot.company,
          location: mem.snapshot.location || '',
          source: mem.snapshot.source || '',
          applyUrl: mem.snapshot.apply_url || '',
          description: mem.snapshot.description || '',
          requiredSkills: mem.snapshot.required_skills || [],
          studentName: 'Candidate',
          studentSkills: mem.kit?.overview?.matchedSkills || [],
        });
      }
      return NextResponse.json({ jobId, snapshot: mem.snapshot, kit: mem.kit });
    }

    const [snapRes, kitRes] = await Promise.all([
      supabase.from('job_snapshots').select('*').eq('id', jobId).eq('user_id', user.id).maybeSingle(),
      supabase.from('prep_kits').select('*').eq('job_id', jobId).eq('user_id', user.id).maybeSingle(),
    ]);

    if (!snapRes.data) {
      return NextResponse.json({ error: 'Job snapshot not found' }, { status: 404 });
    }

    let kitData = kitRes.data?.kit_data || null;
    if (kitData && !kitData.companyPrep?.questionBank) {
      kitData = {
        ...kitData,
        companyPrep: await generateCompanyPrep({
          jobId,
          title: snapRes.data.title,
          company: snapRes.data.company,
          location: snapRes.data.location || '',
          source: snapRes.data.source || '',
          applyUrl: snapRes.data.apply_url || '',
          description: snapRes.data.description || '',
          requiredSkills: snapRes.data.required_skills || [],
          studentName: 'Candidate',
          studentSkills: kitData?.overview?.matchedSkills || [],
        }),
      };
    }

    return NextResponse.json({
      jobId,
      snapshot: snapRes.data,
      kit: kitData,
    });
  } catch (err) {
    console.error('[/api/jobs/prepare] GET error:', err);
    return NextResponse.json({ error: 'Failed to load preparation kit' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient();
    const authUser = await getAuthenticatedUser();
    const { data: { user: sbUser } } = await supabase.auth.getUser();
    const user = sbUser || (authUser ? { id: authUser.id, email: authUser.email } : null);
    if (!user) return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 });

    const body = await req.json();
    const parsed = PrepareSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid job payload' }, { status: 400 });
    }

    const d = parsed.data;
    const cacheKey = makeCacheKey(user.id, d.id, d.company, d.title);
    const existingMem = memoryKitCache.get(`${user.id}:${d.id}`);

    if (!d.forceRefresh && existingMem && existingMem.cacheKey === cacheKey && existingMem.kit?.companyPrep?.questionBank) {
      return NextResponse.json({ jobId: d.id, snapshot: existingMem.snapshot, kit: existingMem.kit, cached: true });
    }

    let profileSkills = [...d.studentSkills];
    let profileProjects = [...d.studentProjects];
    let hasResume = false;
    try {
      const [profRes, docRes] = await Promise.all([
        supabase.from('profiles').select('skills, projects, full_name').eq('id', user.id).maybeSingle(),
        supabase.from('documents').select('id').eq('user_id', user.id).eq('category', 'resume').limit(1),
      ]);
      if (profRes.data) {
        if (Array.isArray(profRes.data.skills)) {
          profileSkills = Array.from(new Set([...profileSkills, ...profRes.data.skills.map(String)]));
        }
        if (Array.isArray(profRes.data.projects)) {
          profileProjects = Array.from(new Set([...profileProjects, ...profRes.data.projects.map((p: any) => (typeof p === 'string' ? p : p?.title || p?.name || '')).filter(Boolean)]));
        }
      }
      if (docRes.data && docRes.data.length > 0) {
        hasResume = true;
      }
    } catch {
      // Non-blocking profile/doc lookup
    }

    const baseKit = buildDeterministicKit({ ...d, studentSkills: profileSkills });
    const companyPrep = await generateCompanyPrep({
      jobId: d.id,
      title: d.title,
      company: d.company,
      location: d.location,
      source: d.source,
      applyUrl: d.applyUrl,
      description: d.description,
      requiredSkills: d.requiredSkills,
      studentName: d.studentName,
      studentSkills: profileSkills,
      studentProjects: profileProjects,
      hasResume,
    });

    const kit = {
      ...baseKit,
      companyPrep,
    };

    const snapshot = {
      id: d.id,
      user_id: user.id,
      title: d.title,
      company: d.company,
      location: d.location,
      source: d.source,
      apply_url: d.applyUrl,
      description: d.description,
      required_skills: d.requiredSkills,
    };

    memoryKitCache.set(`${user.id}:${d.id}`, { snapshot, kit, cacheKey });

    try {
      await supabase.from('job_snapshots').upsert(snapshot);
      await supabase.from('prep_kits').upsert(
        {
          user_id: user.id,
          job_id: d.id,
          kit_data: kit,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id,job_id' }
      );
    } catch {
      // Non-blocking if migration not yet applied
    }

    return NextResponse.json({ jobId: d.id, snapshot, kit });
  } catch (err) {
    console.error('[/api/jobs/prepare] POST error:', err);
    return NextResponse.json({ error: 'Failed to prepare kit' }, { status: 500 });
  }
}
