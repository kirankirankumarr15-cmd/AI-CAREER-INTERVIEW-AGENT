import { NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/auth/serverAuth';
import { getStudentLongTermMemory } from '@/lib/ai/studentMemory';
import { learningStore } from '@/lib/ai/learningStore';
import { retrieveKnowledge } from '@/lib/rag/knowledgeBase';

export async function GET() {
  try {
    const authUser = await getAuthenticatedUser();
    const userId = authUser?.id || 'student-demo';
    const memory = getStudentLongTermMemory(userId);

    const recommendedResources: Array<{ topic: string; resources: any[] }> = [];
    for (const topic of memory.weakSubjects.slice(0, 2)) {
      try {
        const rag = await retrieveKnowledge({
          query: `${topic} interview concepts and examples`,
          matchCount: 3,
          minSimilarity: 0.3,
        });
        recommendedResources.push({
          topic,
          resources: (rag.results || []).map((r: any) => ({
            title: r.documentTitle,
            snippet: String(r.content || '').slice(0, 220),
            sourceUrl: r.sourceUrl,
          })),
        });
      } catch {}
    }

    return NextResponse.json({
      memory,
      recommendedResources,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to load student memory' }, { status: 500 });
  }
}

export async function DELETE() {
  try {
    const authUser = await getAuthenticatedUser();
    if (!authUser?.id) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }
    const result = learningStore.clearUserHistory(authUser.id);
    return NextResponse.json({ ok: true, ...result });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to clear history' }, { status: 500 });
  }
}
