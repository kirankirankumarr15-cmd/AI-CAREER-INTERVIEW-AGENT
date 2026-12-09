import { NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/auth/serverAuth';
import { extractTextFromBuffer } from '@/lib/rag/extractors';
import { generateText } from '@/lib/ai/gemini';
import { placementStore } from '@/lib/placement/placementStore';

export const runtime = 'nodejs';
export const maxDuration = 120;

const ALLOWED_EXT = ['.pdf', '.doc', '.docx', '.txt', '.md', '.jpg', '.jpeg', '.png'];

export async function POST(req: Request) {
  try {
    const authUser = await getAuthenticatedUser();
    const userId = authUser?.id || 'student-demo';

    const form = await req.formData();
    const file = form.get('file') as File | null;
    const docType = String(form.get('docType') || 'Resume');
    const existingProfileRaw = String(form.get('existingProfile') || '{}');
    let existingProfile: Record<string, any> = {};
    try {
      existingProfile = JSON.parse(existingProfileRaw);
    } catch {}

    if (!file) return NextResponse.json({ error: 'File is required' }, { status: 400 });
    const lowerName = file.name.toLowerCase();
    if (!ALLOWED_EXT.some((e) => lowerName.endsWith(e))) {
      return NextResponse.json({ error: `Unsupported file type. Allowed: ${ALLOWED_EXT.join(', ')}` }, { status: 400 });
    }
    if (file.size > 8 * 1024 * 1024) {
      return NextResponse.json({ error: 'File too large (max 8MB)' }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    let extractedText = '';

    if (lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg') || lowerName.endsWith('.png')) {
      try {
        const Tesseract = await import('tesseract.js');
        const worker = await Tesseract.createWorker('eng');
        const { data } = await worker.recognize(buffer);
        await worker.terminate();
        extractedText = (data?.text || '').trim();
      } catch (ocrErr) {
        console.warn('[AnalyzeDoc] OCR error:', ocrErr);
        return NextResponse.json({ error: 'OCR failed on image. Please upload a clearer image or PDF.' }, { status: 422 });
      }
    } else {
      extractedText = await extractTextFromBuffer(buffer, file.name);
    }

    if (!extractedText.trim()) {
      return NextResponse.json({ error: 'No readable text found in document.' }, { status: 400 });
    }

    // Extract structured profile fields without inventing missing data
    let extractedFields: Record<string, any> = {};
    try {
      const prompt = `Extract ONLY explicitly stated facts from this student ${docType} text. If a field is not stated, set it to null or []. NEVER invent information.
Return ONLY valid JSON:
{
  "fullName": string | null,
  "college": string | null,
  "degree": string | null,
  "branch": string | null,
  "graduationYear": number | null,
  "cgpa": number | null,
  "backlogs": number | null,
  "technicalSkills": string[],
  "programmingLanguages": string[],
  "projects": [{ "title": string, "techStack": string[], "summary": string }],
  "internships": [{ "company": string, "role": string, "duration": string }],
  "certifications": string[],
  "achievements": string[],
  "preferredRoles": string[],
  "preferredLocations": string[]
}

DOCUMENT TEXT:
"""
${extractedText.slice(0, 6000)}
"""`;

      const raw = await generateText(prompt, { temperature: 0.1, maxOutputTokens: 1500, timeoutMs: 15000 });
      const clean = raw.replace(/```json/gi, '').replace(/```/g, '').trim();
      extractedFields = JSON.parse(clean);
    } catch {
      extractedFields = { rawPreview: extractedText.slice(0, 500) };
    }

    // Detect conflicts with existing verified profile fields (never auto-overwrite verified info)
    const conflicts: string[] = [];
    if (existingProfile.fullName && extractedFields.fullName && existingProfile.fullName.toLowerCase() !== String(extractedFields.fullName).toLowerCase()) {
      conflicts.push(`Name mismatch: verified "${existingProfile.fullName}" vs document "${extractedFields.fullName}"`);
    }
    if (existingProfile.cgpa && extractedFields.cgpa && Math.abs(Number(existingProfile.cgpa) - Number(extractedFields.cgpa)) > 0.2) {
      conflicts.push(`CGPA mismatch: verified ${existingProfile.cgpa} vs document ${extractedFields.cgpa}`);
    }
    if (existingProfile.graduationYear && extractedFields.graduationYear && Number(existingProfile.graduationYear) !== Number(extractedFields.graduationYear)) {
      conflicts.push(`Graduation year mismatch: verified ${existingProfile.graduationYear} vs document ${extractedFields.graduationYear}`);
    }

    const saved = placementStore.saveStudentDocument({
      userId,
      fileName: file.name,
      docType,
      mimeType: file.type,
      extractedText: extractedText.slice(0, 20000),
      extractedFields,
      conflictsDetected: conflicts,
    });

    return NextResponse.json({
      ok: true,
      document: saved,
      extractedFields,
      conflictsDetected: conflicts,
      requiresStudentVerification: true,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Document analysis failed' }, { status: 500 });
  }
}
