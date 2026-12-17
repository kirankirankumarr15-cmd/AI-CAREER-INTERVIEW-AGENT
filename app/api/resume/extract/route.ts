import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get('file');
    if (!file || !(file instanceof Blob)) {
      return NextResponse.json(
        { error: 'No file provided.', fields: [{ field: 'file', message: 'Please select a resume file.' }] },
        { status: 400 }
      );
    }

    const fileName = (file as File).name || 'resume';
    const lower = fileName.toLowerCase();
    const buffer = Buffer.from(await file.arrayBuffer());

    let extractedText = '';

    if (lower.endsWith('.txt') || file.type === 'text/plain') {
      extractedText = buffer.toString('utf8');
    } else if (lower.endsWith('.pdf') || file.type === 'application/pdf') {
      // Extract readable ASCII/UTF-8 text streams from text-based PDFs
      const raw = buffer.toString('latin1');
      const matches = raw.match(/\(([^()]{2,200})\)/g) || [];
      extractedText = matches
        .map((m) => m.slice(1, -1).replace(/\\([()\\])/g, '$1'))
        .filter((s) => /[a-zA-Z]{2,}/.test(s))
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();

      if (extractedText.length < 30) {
        return NextResponse.json(
          {
            error: 'Could not read text from this PDF. Try a text-based PDF, DOCX, or paste your resume.',
            fields: [{ field: 'file', message: 'Could not read text from this PDF. Try a text-based PDF, DOCX, or paste your resume.' }],
          },
          { status: 422 }
        );
      }
    } else if (lower.endsWith('.docx')) {
      const raw = buffer.toString('utf8');
      const xmlMatches = raw.match(/<w:t[^>]*>([^<]+)<\/w:t>/g) || [];
      extractedText = xmlMatches
        .map((tag) => tag.replace(/<[^>]+>/g, ''))
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (extractedText.length < 20) {
        return NextResponse.json(
          {
            error: 'Could not extract text from this DOCX file. Please try another file or paste your resume.',
            fields: [{ field: 'file', message: 'Could not extract text from DOCX.' }],
          },
          { status: 422 }
        );
      }
    } else {
      return NextResponse.json(
        {
          error: 'Unsupported file format. Upload TXT, text-based PDF, or DOCX.',
          fields: [{ field: 'file', message: 'Unsupported file format.' }],
        },
        { status: 400 }
      );
    }

    return NextResponse.json({ text: extractedText, fileName });
  } catch (err) {
    console.error('[/api/resume/extract] Error:', err);
    return NextResponse.json({ error: 'Failed to extract text from file.' }, { status: 500 });
  }
}
