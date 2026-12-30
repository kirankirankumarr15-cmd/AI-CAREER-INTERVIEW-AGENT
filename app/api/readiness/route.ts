/**
 * /api/readiness
 *
 * GET: Computes live 5-pillar Placement Readiness Index for authenticated student:
 * - Assessments (25%)
 * - Resume (20%)
 * - Interview (25%)
 * - Group Discussion (15%)
 * - Profile (15%)
 *
 * Normalizes for unassessed pillars and determines Top 3 Priority Actions.
 */

import { NextResponse } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { calculateReadinessIndex, PillarRawInputs } from '@/lib/readiness/calculator';
import { getAuthenticatedUser } from '@/lib/auth/serverAuth';
import { getUserOverallPracticeAssessmentScore } from '@/lib/practice/practiceStoreServer';
import { getPackAttemptHistoryAndStatus } from '@/lib/practice/packs/packEngineServer';
import { getSqliteDb, practiceDb } from '@/lib/db/nodeDb';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    const authUser = user ? { id: user.id, email: user.email } : await getAuthenticatedUser();

    const userId = authUser?.id || 'candidate_user';

    const inputs: PillarRawInputs = {
      assessmentScore: null,
      resumeScore: null,
      interviewScore: null,
      gdScore: null,
      profileScore: null,
    };

    // If connected to Supabase, query live user scores (using actual column names overall_score & case-insensitive statuses)
    if (user) {
      try {
        const { data: profile } = await supabase
          .from('profiles')
          .select('cgpa, target_role, skills, verification_status')
          .eq('id', user.id)
          .single();

        if (profile) {
          let pScore = 40;
          if (profile.cgpa && profile.cgpa > 0) pScore += 20;
          if (profile.target_role) pScore += 20;
          if (profile.skills && profile.skills.length > 0) pScore += 20;
          inputs.profileScore = Math.min(100, pScore);
        }

        const { data: resume } = await supabase
          .from('resume_versions')
          .select('latest_ats_score')
          .eq('user_id', user.id)
          .order('updated_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (resume && resume.latest_ats_score !== undefined && resume.latest_ats_score !== null) {
          inputs.resumeScore = Number(resume.latest_ats_score);
        }

        const { data: interviews } = await supabase
          .from('interview_sessions')
          .select('overall_score, status')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false })
          .limit(5);

        const completedInt = (interviews || []).find(
          (i: any) => String(i.status || '').toLowerCase() === 'completed' && i.overall_score != null
        );
        if (completedInt) {
          inputs.interviewScore = Number(completedInt.overall_score);
        }

        const { data: gdRows } = await supabase
          .from('gd_sessions')
          .select('overall_score, status')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false })
          .limit(5);

        const completedGd = (gdRows || []).find(
          (g: any) => String(g.status || '').toLowerCase() === 'completed' && g.overall_score != null
        );
        if (completedGd) {
          inputs.gdScore = Number(completedGd.overall_score);
        }

        const { data: asmtRows } = await supabase
          .from('assessment_attempts')
          .select('percentage, status')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false })
          .limit(5);

        const completedAsmt = (asmtRows || []).find(
          (a: any) => String(a.status || '').toLowerCase() === 'completed' && a.percentage != null
        );
        if (completedAsmt) {
          inputs.assessmentScore = Number(completedAsmt.percentage);
        }
      } catch {
        // Fall back to local SQLite persistent evaluations
      }
    }

    // Hydrate from verified local SQLite sessions when Supabase records are absent
    try {
      if (inputs.interviewScore === null) {
        const localInts = practiceDb
          .getUserInterviewSessions(userId)
          .filter((s: any) => String(s.status || '').toLowerCase() === 'completed' && typeof s.overallScore === 'number');
        if (localInts.length > 0) {
          inputs.interviewScore = Number(localInts[0].overallScore);
        }
      }
      if (inputs.gdScore === null) {
        const db = getSqliteDb();
        const tableExists = db
          .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='gd_evaluation_records'")
          .get();
        if (tableExists) {
          const latestGd = db
            .prepare("SELECT overall_score FROM gd_evaluation_records WHERE user_id = ? AND evaluation_status = 'EVALUATED' ORDER BY created_at DESC LIMIT 1")
            .get(userId) as { overall_score?: number } | undefined;
          if (typeof latestGd?.overall_score === 'number') {
            inputs.gdScore = Number(latestGd.overall_score);
          }
        }
      }
    } catch {}

    // Blend live Practice Arena weighted score + Pack test results into Assessments pillar
    try {
      const scoresToBlend: number[] = [];
      const practiceScore = getUserOverallPracticeAssessmentScore(userId);
      if (practiceScore !== null) scoresToBlend.push(practiceScore);
      const packHistory = getPackAttemptHistoryAndStatus(userId);
      if (packHistory.completedAttempts.length > 0) {
        scoresToBlend.push(Number(packHistory.completedAttempts[0].percentage || 0));
      }
      if (scoresToBlend.length > 0) {
        const avgPractice = Math.round(scoresToBlend.reduce((a, b) => a + b, 0) / scoresToBlend.length);
        inputs.assessmentScore =
          inputs.assessmentScore === null || inputs.assessmentScore === undefined
            ? avgPractice
            : Math.round((Number(inputs.assessmentScore) + avgPractice) / 2);
      }
    } catch {}

    const report = calculateReadinessIndex(inputs, authUser?.email || 'Student');

    // Persist snapshot to database if available
    if (user) {
      try {
        await supabase.from('readiness_snapshots').insert({
          user_id: user.id,
          overall_score: report.overallScore,
          coverage_pct: report.coveragePercentage,
          assessment_score: inputs.assessmentScore,
          resume_score: inputs.resumeScore,
          interview_score: inputs.interviewScore,
          gd_score: inputs.gdScore,
          profile_score: inputs.profileScore,
          weights_used: {
            assessments: 25,
            resume: 20,
            interview: 25,
            groupDiscussion: 15,
            profile: 15,
          },
          top_recommendations: report.topRecommendations,
        });
      } catch {
        // Handled
      }
    }

    return NextResponse.json({
      success: true,
      report,
    });
  } catch (err) {
    return NextResponse.json(
      { error: 'Failed to compute readiness index', details: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}

