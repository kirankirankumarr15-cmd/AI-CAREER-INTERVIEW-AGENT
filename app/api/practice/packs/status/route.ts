import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/auth/serverAuth';
import {
  buildAttemptEvaluationPayload,
  buildSanitizedSessionPayload,
  getPackAttemptById,
  getPackAttemptHistoryAndStatus,
  getPackBlueprints,
} from '@/lib/practice/packs/packEngineServer';
import { getHowToUseForScope, getResourcesForScope } from '@/lib/practice/resourcesCatalog';
import { APTITUDE_SPRINT_TOPICS } from '@/lib/practice/packs/aptitudeSprintBank';
import { CORE_CS_MODULES } from '@/lib/practice/packs/coreCsPackBank';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const user = await getAuthenticatedUser();
    const { searchParams } = new URL(req.url);
    const packSlug = searchParams.get('pack') as 'tcs-nqt' | 'core-cs' | 'aptitude-sprint' | null;
    const attemptId = searchParams.get('attemptId');

    if (attemptId) {
      if (!user) {
        return NextResponse.json({ error: 'Please sign in to view attempt details.' }, { status: 401 });
      }
      const attempt = getPackAttemptById(attemptId, user.id);
      if (!attempt) {
        return NextResponse.json({ error: 'Test attempt not found.' }, { status: 404 });
      }
      if (attempt.status === 'in_progress') {
        return NextResponse.json({
          success: true,
          status: 'in_progress',
          session: buildSanitizedSessionPayload(attempt),
        });
      }
      return NextResponse.json({
        success: true,
        status: attempt.status,
        evaluation: buildAttemptEvaluationPayload(attempt),
      });
    }

    const blueprints = getPackBlueprints(packSlug || undefined);

    if (packSlug) {
      const history = user
        ? getPackAttemptHistoryAndStatus(user.id, packSlug)
        : { activeAttempt: null, completedAttempts: [] };
      const resources = getResourcesForScope('pack', packSlug);

      // Compute sprint analytics if aptitude-sprint
      let sprintAnalytics: Record<string, unknown> | undefined;
      if (packSlug === 'aptitude-sprint') {
        const topicTimeStats = new Map<string, { totalSecs: number; correct: number; total: number }>();
        const completedDays = new Set<string>();
        for (const att of history.completedAttempts) {
          completedDays.add(att.startedAt.slice(0, 10));
          for (const sec of att.sectionScores) {
            const cur = topicTimeStats.get(sec.name) || { totalSecs: 0, correct: 0, total: 0 };
            cur.totalSecs += sec.avgTimeSecs * sec.total;
            cur.correct += sec.correct;
            cur.total += sec.total;
            topicTimeStats.set(sec.name, cur);
          }
        }
        sprintAnalytics = {
          streakDays: completedDays.size,
          totalSprintsCompleted: history.completedAttempts.length,
          topics: APTITUDE_SPRINT_TOPICS,
          topicBreakdown: Array.from(topicTimeStats.entries())
            .map(([topic, s]) => ({
              topic,
              avgSecs: s.total > 0 ? Math.round(s.totalSecs / s.total) : 0,
              accuracyPct: s.total > 0 ? Math.round((s.correct / s.total) * 100) : 0,
              attempts: s.total,
            }))
            .sort((a, b) => b.avgSecs - a.avgSecs),
        };
      }

      return NextResponse.json({
        success: true,
        packSlug,
        blueprints,
        activeAttempt: history.activeAttempt,
        completedAttempts: history.completedAttempts,
        resources,
        howToUse: getHowToUseForScope(packSlug),
        ...(packSlug === 'core-cs' ? { modules: CORE_CS_MODULES } : {}),
        ...(sprintAnalytics ? { sprintAnalytics } : {}),
      });
    }

    // All three packs summary for Practice Hub top cards
    const summaries = (['tcs-nqt', 'core-cs', 'aptitude-sprint'] as const).map((slug) => {
      const history = user
        ? getPackAttemptHistoryAndStatus(user.id, slug)
        : { activeAttempt: null, completedAttempts: [] };
      return {
        slug,
        blueprints: blueprints.filter((b) => b.packSlug === slug),
        hasActiveAttempt: Boolean(history.activeAttempt),
        activeAttemptId: history.activeAttempt?.id || null,
        completedCount: history.completedAttempts.length,
        latestScorePct: history.completedAttempts[0]?.percentage ?? null,
        latestEstimate: history.completedAttempts[0]?.readinessEstimate ?? null,
        resourceCount: getResourcesForScope('pack', slug).length,
      };
    });

    return NextResponse.json({ success: true, packs: summaries });
  } catch (err) {
    console.error('Error loading pack status:', err);
    return NextResponse.json({ error: 'Failed to load practice pack data.' }, { status: 500 });
  }
}
