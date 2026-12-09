import { NextResponse } from 'next/server';
import { requireAdminPermission } from '@/lib/admin/context';
import { learningStore } from '@/lib/ai/learningStore';

export async function GET(req: Request) {
  const auth = await requireAdminPermission('knowledge.read');
  if (auth.response) return auth.response;

  const { searchParams } = new URL(req.url);
  const version = searchParams.get('version') || 'v1';
  const download = searchParams.get('download') === '1';

  const exported = learningStore.exportFineTuningJsonl({
    datasetVersion: version,
    verifiedOnly: true,
  });

  if (download) {
    return new NextResponse(exported.jsonl, {
      status: 200,
      headers: {
        'Content-Type': 'application/jsonl; charset=utf-8',
        'Content-Disposition': `attachment; filename="prism-training-dataset-${version}.jsonl"`,
      },
    });
  }

  return NextResponse.json({
    ...exported,
    notice:
      'This exports a curated, PII-scrubbed JSONL dataset for future supported fine-tuning workflows. Exporting data does not fine-tune Gemini automatically; RAG remains the primary live knowledge mechanism.',
  });
}
