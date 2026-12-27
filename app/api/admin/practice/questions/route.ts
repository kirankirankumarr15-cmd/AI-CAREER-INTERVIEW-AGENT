import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdminPermission } from '@/lib/admin/context';
import { createClient } from '@/utils/supabase/server';
import {
  getArenaQuestionsForCategory,
  getLiveCategoryCounts,
  insertGeneratedPracticeQuestions,
  listAdminPracticeQuestions,
  updateAdminPracticeQuestion,
} from '@/lib/practice/practiceStoreServer';
import { generatePracticeBatch } from '@/lib/practice/seedPracticeCore';
import type { Question } from '@/lib/practice/questions';

export const dynamic = 'force-dynamic';

const GenerateSchema = z.object({
  category: z.string().min(1).max(60),
  count: z.number().int().min(1).max(15).default(5),
});

const PatchSchema = z.object({
  id: z.string().min(1).max(120),
  title: z.string().min(2).max(160).optional(),
  description: z.string().min(5).optional(),
  difficulty: z.enum(['Easy', 'Medium', 'Hard']).optional(),
  subtopic: z.string().min(1).max(80).optional(),
  approach: z.string().optional(),
  solution: z.string().optional(),
  reviewed: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

export async function GET(req: NextRequest) {
  const auth = await requireAdminPermission('analytics.read');
  if (auth.response) return auth.response;

  const { searchParams } = new URL(req.url);
  const category = searchParams.get('category') || 'all';
  const status = (searchParams.get('status') || 'all') as 'all' | 'pending' | 'approved' | 'disabled';

  const questions = listAdminPracticeQuestions({ category, status });
  const counts = getLiveCategoryCounts();
  const pendingCount = listAdminPracticeQuestions({ status: 'pending' }).length;

  return NextResponse.json({
    success: true,
    questions,
    counts,
    pendingCount,
  });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAdminPermission('analytics.read');
  if (auth.response) return auth.response;

  const parsed = PatchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: 'Invalid update payload.' }, { status: 400 });
  }

  const { id, ...updates } = parsed.data;
  const updated = updateAdminPracticeQuestion(id, updates);
  if (!updated) {
    return NextResponse.json({ success: false, error: 'Question not found.' }, { status: 404 });
  }

  try {
    const supabase = await createClient();
    await supabase
      .from('practice_questions')
      .update({
        ...(updates.title !== undefined ? { title: updates.title } : {}),
        ...(updates.description !== undefined ? { statement: updates.description, description: updates.description } : {}),
        ...(updates.difficulty !== undefined ? { difficulty: updates.difficulty } : {}),
        ...(updates.subtopic !== undefined ? { subtopic: updates.subtopic } : {}),
        ...(updates.approach !== undefined ? { approach: updates.approach } : {}),
        ...(updates.solution !== undefined ? { explanation: updates.solution } : {}),
        ...(updates.reviewed !== undefined ? { reviewed: updates.reviewed } : {}),
        ...(updates.isActive !== undefined ? { is_active: updates.isActive } : {}),
      })
      .eq('id', id);
  } catch {}

  return NextResponse.json({ success: true, question: updated });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminPermission('analytics.read');
  if (auth.response) return auth.response;

  const parsed = GenerateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: 'Invalid generation request.' }, { status: 400 });
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      { success: false, error: 'GEMINI_API_KEY is not configured on the server.' },
      { status: 503 }
    );
  }

  try {
    const existing = getArenaQuestionsForCategory(parsed.data.category, { includeUnreviewed: true });
    const generated = await generatePracticeBatch({
      category: parsed.data.category,
      count: parsed.data.count,
      existingTitles: existing.map((q) => q.title),
      apiKey,
      modelName: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
    });

    const mapped: Question[] = generated.map((item, idx) => ({
      id: `${parsed.data.category}-ai-${Date.now()}-${idx}`,
      number: existing.length + idx + 1,
      title: item.title,
      slug: `${parsed.data.category}-${item.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 50)}`,
      type: item.type,
      category: parsed.data.category,
      topic: item.subtopic,
      subtopic: item.subtopic,
      difficulty: item.difficulty,
      description: item.description,
      examples: [],
      hints: item.hints.map((text, hIdx) => ({ level: Math.min(4, hIdx + 1) as 1 | 2 | 3 | 4, text })),
      approach: item.approach,
      solution: item.solution,
      explanation: item.explanation,
      keyPoints: item.keyPoints,
      followUps: item.followUps,
      expectedComplexity: item.expectedComplexity,
      codeSamples: item.codeSamples,
      testCases: [],
      companies: ['Commonly asked topic'],
      frequencyLevel: item.frequencyLevel,
      frequencyNote: 'AI-generated question awaiting admin review.',
      tags: item.tags,
      roleRelevance: ['Software Engineer'],
      points: item.difficulty === 'Hard' ? 160 : item.difficulty === 'Medium' ? 120 : 90,
      isActive: true,
      reviewed: false,
      aiGenerated: true,
    }));

    const result = insertGeneratedPracticeQuestions(mapped);
    return NextResponse.json({
      success: true,
      insertedCount: result.inserted.length,
      skippedDuplicates: result.skippedDuplicates,
      inserted: result.inserted,
    });
  } catch (err) {
    console.error('Admin practice generation error:', err);
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : 'Failed to generate questions.',
      },
      { status: 500 }
    );
  }
}
