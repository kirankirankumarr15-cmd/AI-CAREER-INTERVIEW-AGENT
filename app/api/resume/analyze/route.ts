/**
 * /api/resume/analyze/route.ts
 *
 * Core ATS Match & Parser Audit API.
 * 
 * Pipeline:
 * 1. Zod input validation
 * 2. Supabase auth and RLS check
 * 3. Sanitizes input & defends against prompt injection
 * 4. Extracts requirements via SHA-256 cached extractor
 * 5. Runs pure deterministic scoring engine (same input -> exact same score)
 * 6. Generates verified-data profile summary rewrite
 * 7. Records audit into ats_analyses table for history & trend tracking
 */

import { NextRequest, NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { createClient } from '@/utils/supabase/server';
import { getAuthenticatedUser } from '@/lib/auth/serverAuth';
import { z } from 'zod';
import { runDeterministicATSAnalysis } from '@/lib/resume/ats-engine';
import { evaluateResume34 } from '@/lib/resume/ats-evaluator-34';
import { extractJDRequirements, computeJDHash, generateVerifiedProfileSummary } from '@/lib/resume/jd-extractor';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

const analysisCache = new Map<string, { payload: any; cachedAt: number }>();
const CACHE_TTL_MS = 10 * 60 * 1000;

function fallbackExtractRequirements(jd: string, roleHint?: string) {
  const tokens = jd
    .toLowerCase()
    .replace(/[^a-z0-9+.#\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);
  const unique = Array.from(new Set(tokens)).slice(0, 15);
  return {
    roleTitle: roleHint || 'Software Developer',
    requiredSkills: unique.map((k) => ({ keyword: k, category: 'hard_skill' as const, weight: 1 })),
    preferredSkills: [],
    experienceLevel: 'Fresher',
    injectionAttemptDetected: false,
  };
}

const AnalyzeRequestSchema = z.object({
  resumeText: z.string().min(10, 'Resume text must be at least 10 characters').max(30000),
  jdText: z.string().min(3, 'Job description must be at least 3 characters').max(30000).optional(),
  jobDescription: z.string().min(3).max(30000).optional(),
  targetRole: z.string().max(200).optional(),
  resumeVersionId: z.string().uuid().optional(),
  jobId: z.string().uuid().optional(),
  isSingleColumn: z.boolean().optional().default(true),
  hasNoTables: z.boolean().optional().default(true),
});

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient();
    const authUser = await getAuthenticatedUser();
    const { data: { user: sbUser } } = await supabase.auth.getUser();
    const user = sbUser || (authUser ? { id: authUser.id, email: authUser.email } : null);

    if (!user) {
      return NextResponse.json({ error: 'Unauthenticated. Please sign in.' }, { status: 401 });
    }

    const body = await req.json();
    const normalizedBody = {
      ...body,
      jdText: body?.jdText || body?.jobDescription || '',
    };
    const parsed = AnalyzeRequestSchema.safeParse(normalizedBody);

    if (!parsed.success || !normalizedBody.jdText.trim()) {
      const issues = parsed.success
        ? [{ field: 'jdText', message: 'Job description is required.' }]
        : parsed.error.issues.map((i) => ({
            field: i.path.join('.') || 'payload',
            message: i.message,
          }));
      console.warn('[/api/resume/analyze] Validation failed on fields:', issues.map((i) => i.field));
      return NextResponse.json(
        {
          error: issues[0]?.message || 'Invalid input payload',
          fields: issues,
        },
        { status: 400 }
      );
    }

    const t0 = Date.now();
    const rawJd = parsed.data.jdText || parsed.data.jobDescription || '';
    const jdText = rawJd.replace(/\s+/g, ' ').trim().slice(0, 4000);
    const resumeText = parsed.data.resumeText.replace(/\s+/g, ' ').trim().slice(0, 6000);
    const { resumeVersionId, jobId, isSingleColumn, hasNoTables, targetRole } = parsed.data;

    const cacheKey = crypto
      .createHash('sha256')
      .update(`${resumeText}|${jdText}|${targetRole || ''}`)
      .digest('hex');
    const cached = analysisCache.get(cacheKey);
    if (cached && Date.now() - cached.cachedAt < CACHE_TTL_MS) {
      return NextResponse.json({
        ...cached.payload,
        cached: true,
        timings: { totalMs: Date.now() - t0, cacheHit: true },
      });
    }

    // 1. Extract requirements (6s cap + deterministic fallback)
    const tJd0 = Date.now();
    const requirements = await Promise.race([
      extractJDRequirements(jdText, supabase),
      new Promise<ReturnType<typeof fallbackExtractRequirements>>((resolve) =>
        setTimeout(() => resolve(fallbackExtractRequirements(jdText, targetRole)), 6000)
      ),
    ]);
    const jdExtractionMs = Date.now() - tJd0;
    const jdHash = computeJDHash(jdText);

    // 2. Run deterministic ATS scoring engine & 34-checkpoint rubric
    const tAts0 = Date.now();
    const analysis = runDeterministicATSAnalysis(resumeText, requirements as any, {
      isSingleColumn,
      hasNoTables,
    });
    const deterministicAtsMs = Date.now() - tAts0;

    const tRub0 = Date.now();
    const rubric34 = evaluateResume34(resumeText, requirements.roleTitle, jdText);
    const rubric34Ms = Date.now() - tRub0;

    // 3. Fetch verified profile data to generate truthful profile summary rewrite
    let profileSummaryRewrite = '';
    try {
      const [profRes, skillsRes, projRes] = await Promise.all([
        supabase.from('profiles').select('fullName, target_role, college, graduation_year').eq('id', user.id).maybeSingle(),
        supabase.from('skills').select('name, verified').eq('user_id', user.id).eq('verified', true),
        supabase.from('projects').select('title, tech_stack, verified').eq('user_id', user.id).eq('verified', true),
      ]);

      const verifiedSkills = (skillsRes.data || []).map((s) => s.name);
      const verifiedProjects = (projRes.data || []).map((p) => ({ title: p.title, tech_stack: p.tech_stack }));

      profileSummaryRewrite = generateVerifiedProfileSummary(
        profRes.data || {},
        verifiedSkills,
        verifiedProjects
      );
    } catch (profErr) {
      console.warn('Could not load profile for summary rewrite:', profErr);
    }

    // 4. Record audit in ats_analyses table
    try {
      await supabase.from('ats_analyses').insert({
        user_id: user.id,
        resume_version_id: resumeVersionId || null,
        job_id: jobId || null,
        jd_text: jdText.slice(0, 5000),
        jd_hash: jdHash,
        score_total: analysis.overallScore,
        breakdown: analysis.breakdown,
        keywords: analysis.keywords,
        issues: analysis.issues,
        suggestions: {
          profileSummaryRewrite,
          injectionAttemptDetected: requirements.injectionAttemptDetected,
        },
        model_info: 'deterministic_engine_v1 + jd_cache',
      });
    } catch (dbErr) {
      console.warn('Could not persist ats_analyses record:', dbErr);
    }

    const totalMs = Date.now() - t0;
    const timings = { jdExtractionMs, deterministicAtsMs, rubric34Ms, totalMs, cacheHit: false };
    console.log('[ATS Analyze Timings]', timings);

    const responsePayload = {
      success: true,
      analysis: {
        ...analysis,
        rubric34,
        profileSummaryRewrite,
        injectionAttemptDetected: requirements.injectionAttemptDetected,
        jdHash,
      },
      timings,
    };

    if (analysisCache.size >= 100) {
      const oldestKey = analysisCache.keys().next().value;
      if (oldestKey) analysisCache.delete(oldestKey);
    }
    analysisCache.set(cacheKey, { payload: responsePayload, cachedAt: Date.now() });

    return NextResponse.json(responsePayload);
  } catch (err: unknown) {
    console.error('Error in /api/resume/analyze:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Internal Server Error' },
      { status: 500 }
    );
  }
}
