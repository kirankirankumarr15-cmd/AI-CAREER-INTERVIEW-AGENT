import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/utils/supabase/server';
import { getAuthenticatedUser } from '@/lib/auth/serverAuth';
import { GD_TOPICS_CATALOG } from '@/lib/gd/topicsCatalog';

export const dynamic = 'force-dynamic';

const TopicSchema = z.object({
  title: z.string().min(5).max(300),
  category: z.enum(['Technology & AI', 'Workplace & Careers', 'Education', 'Society & India', 'Abstract']),
  difficulty: z.enum(['easy', 'medium', 'hard']),
  stance_a_label: z.string().min(3).max(200),
  stance_b_label: z.string().min(3).max(200),
  key_angles: z.array(z.string()).default([]),
  sample_facts: z.array(z.string()).default([]),
  is_active: z.boolean().default(true),
});

async function requireAdmin() {
  const user = await getAuthenticatedUser();
  if (!user || !['admin', 'super_admin', 'tpo'].includes((user.role || '').toLowerCase())) {
    return null;
  }
  return user;
}

export async function GET(req: NextRequest) {
  try {
    const includeInactive = req.nextUrl.searchParams.get('includeInactive') === '1';
    const supabase = await createClient();

    let query = supabase.from('gd_topics').select('*').order('created_at', { ascending: false });
    if (!includeInactive) {
      query = query.eq('is_active', true);
    }

    const { data, error } = await query;
    if (!error && Array.isArray(data) && data.length > 0) {
      return NextResponse.json({ topics: data, source: 'database' });
    }

    return NextResponse.json({
      topics: includeInactive ? GD_TOPICS_CATALOG : GD_TOPICS_CATALOG.filter((t) => t.is_active),
      source: 'catalog',
    });
  } catch {
    return NextResponse.json({ topics: GD_TOPICS_CATALOG, source: 'catalog' });
  }
}

export async function POST(req: NextRequest) {
  const adminUser = await requireAdmin();
  if (!adminUser) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const parsed = TopicSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid topic payload', details: parsed.error.flatten() }, { status: 400 });
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('gd_topics')
    .insert(parsed.data)
    .select('*')
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ topic: data }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const adminUser = await requireAdmin();
  if (!adminUser) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const id = String(body?.id || '').trim();
  if (!id) {
    return NextResponse.json({ error: 'Topic id is required' }, { status: 400 });
  }

  const updates: Record<string, unknown> = {};
  if (typeof body.is_active === 'boolean') updates.is_active = body.is_active;
  if (typeof body.title === 'string' && body.title.trim()) updates.title = body.title.trim();
  if (typeof body.stance_a_label === 'string') updates.stance_a_label = body.stance_a_label.trim();
  if (typeof body.stance_b_label === 'string') updates.stance_b_label = body.stance_b_label.trim();
  if (['easy', 'medium', 'hard'].includes(body.difficulty)) updates.difficulty = body.difficulty;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('gd_topics')
    .update(updates)
    .eq('id', id)
    .select('*')
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ topic: data });
}
