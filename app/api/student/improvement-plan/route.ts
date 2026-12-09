import { NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/auth/serverAuth';
import { getStudentLongTermMemory } from '@/lib/ai/studentMemory';
import { placementStore } from '@/lib/placement/placementStore';
import { retrieveKnowledge } from '@/lib/rag/knowledgeBase';

export async function GET() {
  try {
    const authUser = await getAuthenticatedUser();
    const userId = authUser?.id || 'student-demo';
    const memory = getStudentLongTermMemory(userId);
    const applications = placementStore.listApplications(userId);

    const focusTopics = memory.weakSubjects.length > 0 ? memory.weakSubjects : ['DBMS', 'Data Structures', 'System Design'];
    const recommendedResources: any[] = [];

    for (const topic of focusTopics.slice(0, 3)) {
      try {
        const rag = await retrieveKnowledge({ query: `${topic} interview concepts`, matchCount: 2, minSimilarity: 0.25 });
        for (const r of rag.results || []) {
          recommendedResources.push({
            topic,
            title: r.documentTitle || topic,
            snippet: String(r.content || '').slice(0, 200),
            sourceUrl: r.sourceUrl || null,
          });
        }
      } catch {}
    }

    const dailyPlan = [
      { day: 'Today', task: `Review core ${focusTopics[0]} interview concepts and solve 2 practice questions.`, module: '/practice' },
      { day: 'Tomorrow', task: `Complete a targeted ${focusTopics[0]} mock interview in PRISM Interview Room.`, module: '/interview' },
    ];

    const weeklyPlan = [
      { week: 'Week 1', goal: `Raise ${focusTopics.join(', ')} readiness above 75% and align resume keywords with target jobs.`, module: '/jobs' },
      { week: 'Week 2', goal: `Review ${applications.length} tracked applications and practice company-specific rounds.`, module: '/applications' },
    ];

    return NextResponse.json({
      weakSubjects: memory.weakSubjects,
      strongSubjects: memory.strongSubjects,
      averageInterviewScore: memory.averageScore,
      trackedApplicationsCount: applications.length,
      dailyPlan,
      weeklyPlan,
      recommendedResources,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to build improvement plan' }, { status: 500 });
  }
}
