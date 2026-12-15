import { NextResponse } from 'next/server';
import { requireAdminPermission } from '@/lib/admin/context';

export async function GET() {
  const auth = await requireAdminPermission('analytics.read');
  if (auth.response) return auth.response;

  return NextResponse.json({
    role: auth.context.role,
    fullName: auth.context.fullName,
  });
}
