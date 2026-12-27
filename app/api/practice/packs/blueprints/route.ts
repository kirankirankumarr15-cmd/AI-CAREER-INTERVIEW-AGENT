import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdminPermission } from '@/lib/admin/context';
import { getPackBlueprints, updatePackBlueprint } from '@/lib/practice/packs/packEngineServer';

export const dynamic = 'force-dynamic';

const UpdateBlueprintSchema = z.object({
  slug: z.string().min(1).max(80),
  title: z.string().min(3).max(160).optional(),
  totalMinutes: z.number().int().min(10).max(360).optional(),
  negativeMarking: z.number().min(0).max(5).optional(),
  sections: z
    .array(
      z.object({
        id: z.string().min(1),
        name: z.string().min(1),
        part: z.string().optional(),
        minutes: z.number().int().min(1).max(180),
        topicMix: z.array(z.string()),
        count: z.number().int().min(1).max(100),
        type: z.enum(['mcq', 'coding', 'mixed']),
        marksPerQuestion: z.number().min(0.5).max(100),
      })
    )
    .optional(),
});

export async function GET() {
  return NextResponse.json({
    success: true,
    blueprints: getPackBlueprints(),
  });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAdminPermission('analytics.read');
  if (auth.response) return auth.response;

  const parsed = UpdateBlueprintSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: 'Invalid blueprint configuration.' }, { status: 400 });
  }

  const updated = updatePackBlueprint(parsed.data.slug, parsed.data);
  if (!updated) {
    return NextResponse.json({ success: false, error: 'Blueprint not found.' }, { status: 404 });
  }

  return NextResponse.json({ success: true, blueprint: updated });
}
