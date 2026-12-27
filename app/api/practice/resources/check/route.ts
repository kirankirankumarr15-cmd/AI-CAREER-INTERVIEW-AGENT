import { NextResponse } from 'next/server';
import { VERIFIED_PRACTICE_RESOURCES, filterLiveResources } from '@/lib/practice/resourcesCatalog';
import { requireAdminPermission } from '@/lib/admin/context';
import { createClient } from '@/utils/supabase/server';

export const dynamic = 'force-dynamic';

export async function POST() {
  const auth = await requireAdminPermission('analytics.read');
  if (auth.response) return auth.response;

  const checkedAt = new Date().toISOString();
  const { active, dropped } = await filterLiveResources(VERIFIED_PRACTICE_RESOURCES);

  try {
    const supabase = await createClient();
    for (const item of active) {
      await supabase
        .from('practice_resources')
        .update({ last_checked_at: checkedAt, is_active: true })
        .eq('url', item.url);
    }
    for (const dead of dropped) {
      await supabase
        .from('practice_resources')
        .update({ last_checked_at: checkedAt, is_active: false })
        .eq('url', dead.url);
    }
  } catch {
    // Non-blocking if local SQLite mode is active
  }

  return NextResponse.json({
    success: true,
    checkedAt,
    total: VERIFIED_PRACTICE_RESOURCES.length,
    healthyCount: active.length,
    droppedCount: dropped.length,
    dropped,
  });
}
