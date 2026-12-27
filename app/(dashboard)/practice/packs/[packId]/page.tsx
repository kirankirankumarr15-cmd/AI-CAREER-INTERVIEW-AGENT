import Link from 'next/link';
import { getAuthenticatedUser } from '@/lib/auth/serverAuth';
import {
  getPackAttemptHistoryAndStatus,
  getPackBlueprints,
} from '@/lib/practice/packs/packEngineServer';
import { getHowToUseForScope, getResourcesForScope } from '@/lib/practice/resourcesCatalog';
import { CORE_CS_MODULES } from '@/lib/practice/packs/coreCsPackBank';
import { APTITUDE_SPRINT_TOPICS } from '@/lib/practice/packs/aptitudeSprintBank';
import { TcsNqtPackWorkspace } from '@/components/practice/packs/TcsNqtPackWorkspace';
import { CoreCsPackWorkspace } from '@/components/practice/packs/CoreCsPackWorkspace';
import { AptitudeSprintWorkspace } from '@/components/practice/packs/AptitudeSprintWorkspace';

export const dynamic = 'force-dynamic';

interface Props {
  params: Promise<{ packId: string }>;
  searchParams: Promise<{ tab?: string; action?: string }>;
}

export default async function PracticePackPage({ params, searchParams }: Props) {
  const { packId } = await params;
  const { tab, action } = await searchParams;
  const slug = (packId || '').toLowerCase();

  if (slug !== 'tcs-nqt' && slug !== 'core-cs' && slug !== 'aptitude-sprint') {
    return (
      <div className="max-w-xl mx-auto my-12 bg-white border border-slate-200 rounded-2xl p-8 text-center shadow-sm">
        <h2 className="text-lg font-extrabold text-slate-900 mb-2">Practice Pack Not Found</h2>
        <p className="text-sm text-slate-600 mb-5">
          Available packs are TCS NQT &amp; IT Placement Mock Test, Core CS Fundamentals, and Aptitude Sprint.
        </p>
        <Link
          href="/practice"
          className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold inline-block"
        >
          Back to Practice Hub
        </Link>
      </div>
    );
  }

  const user = await getAuthenticatedUser();
  const history = user
    ? getPackAttemptHistoryAndStatus(user.id, slug)
    : { activeAttempt: null, completedAttempts: [] };
  const resources = getResourcesForScope('pack', slug);
  const howToUse = getHowToUseForScope(slug);

  if (slug === 'tcs-nqt') {
    const blueprints = getPackBlueprints('tcs-nqt');
    return (
      <TcsNqtPackWorkspace
        initialTab={tab}
        initialAction={action}
        blueprints={blueprints}
        activeAttempt={history.activeAttempt}
        completedAttempts={history.completedAttempts}
        resources={resources}
        howToUse={howToUse}
      />
    );
  }

  if (slug === 'core-cs') {
    return (
      <CoreCsPackWorkspace
        initialTab={tab}
        initialAction={action}
        modules={CORE_CS_MODULES}
        activeAttempt={history.activeAttempt}
        completedAttempts={history.completedAttempts}
        resources={resources}
        howToUse={howToUse}
      />
    );
  }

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

  return (
    <AptitudeSprintWorkspace
      initialTab={tab}
      topics={APTITUDE_SPRINT_TOPICS}
      activeAttempt={history.activeAttempt}
      completedAttempts={history.completedAttempts}
      resources={resources}
      howToUse={howToUse}
      sprintAnalytics={{
        streakDays: completedDays.size,
        totalSprintsCompleted: history.completedAttempts.length,
        topicBreakdown: Array.from(topicTimeStats.entries())
          .map(([topic, s]) => ({
            topic,
            avgSecs: s.total > 0 ? Math.round(s.totalSecs / s.total) : 0,
            accuracyPct: s.total > 0 ? Math.round((s.correct / s.total) * 100) : 0,
            attempts: s.total,
          }))
          .sort((a, b) => b.avgSecs - a.avgSecs),
      }}
    />
  );
}
