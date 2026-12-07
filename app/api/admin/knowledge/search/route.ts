import { NextResponse } from 'next/server';
import { requireAdminPermission } from '@/lib/admin/context';
import { buildKnowledgeContext, retrieveKnowledge } from '@/lib/rag/knowledgeBase';
import { checkRateLimit, rateLimitResponse } from '@/lib/rag/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = await requireAdminPermission('knowledge.read');
  if (auth.response) return auth.response;
  const rl = checkRateLimit(`knowledge:search:${auth.context.userId}`, 40, 60_000);
  if (!rl.ok) return rateLimitResponse(rl.resetAt);

  try {
    const { searchParams } = new URL(req.url);
    const q = (searchParams.get('q') || '').trim();
    if (!q) return NextResponse.json({ error: 'q query parameter is required' }, { status: 400 });

    const filters = {
      category: searchParams.get('category') || undefined,
      topic: searchParams.get('topic') || undefined,
      company: searchParams.get('company') || undefined,
      jobRole: searchParams.get('jobRole') || undefined,
    };
    const matchCount = Number(searchParams.get('limit') || 6);
    const result = await retrieveKnowledge({ query: q, filters, matchCount });
    const context = buildKnowledgeContext(result.results);
    return NextResponse.json({ ok: true, ...result, context });
  } catch (err: any) {
    console.error('[AdminKnowledgeSearch] error:', err);
    return NextResponse.json({ error: err?.message || 'Search failed' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const auth = await requireAdminPermission('knowledge.read');
  if (auth.response) return auth.response;
  try {
    const body = await req.json();
    const q = String(body.query || body.q || '').trim();
    if (!q) return NextResponse.json({ error: 'query is required' }, { status: 400 });
    const result = await retrieveKnowledge({
      query: q,
      filters: body.filters || {},
      matchCount: body.matchCount || 6,
      minSimilarity: body.minSimilarity,
    });
    return NextResponse.json({ ok: true, ...result, context: buildKnowledgeContext(result.results) });
  } catch (err: any) {
    console.error('[AdminKnowledgeSearch] POST error:', err);
    return NextResponse.json({ error: err?.message || 'Search failed' }, { status: 500 });
  }
}
