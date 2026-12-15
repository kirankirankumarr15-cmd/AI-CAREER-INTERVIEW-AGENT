import 'server-only';
import zlib from 'zlib';

export function cleanExtractedText(text: string): string {
  return (text || '')
    .replace(/\r\n/g, '\n')
    .replace(/\u0000/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Strip prompt-injection patterns from untrusted external documents before storing or passing to LLM.
 */
export function sanitizeDocumentText(text: string): string {
  const cleaned = cleanExtractedText(text);
  const injectionPatterns = [
    /ignore (all )?(previous|above|prior) instructions[^.\n]*/gi,
    /disregard (all )?(previous|above|prior) instructions[^.\n]*/gi,
    /you are now (in )?(developer|jailbreak|dan) mode[^.\n]*/gi,
    /system prompt\s*:[^.\n]*/gi,
    /<\s*(system|assistant|tool_call)\s*>[\s\S]*?<\s*\/\s*\1\s*>/gi,
  ];
  let safe = cleaned;
  for (const pat of injectionPatterns) {
    safe = safe.replace(pat, '[sanitized]');
  }
  return safe.trim();
}

export function isLowQualityContent(text: string): { lowQuality: boolean; reason?: string } {
  const cleaned = cleanExtractedText(text);
  if (cleaned.length < 80) {
    return { lowQuality: true, reason: 'Content too short (< 80 chars)' };
  }
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length < 15) {
    return { lowQuality: true, reason: 'Too few words (< 15 words)' };
  }
  const alphaChars = (cleaned.match(/[a-zA-Z0-9]/g) || []).length;
  if (alphaChars / cleaned.length < 0.45) {
    return { lowQuality: true, reason: 'Mostly non-alphanumeric noise' };
  }
  const lower = cleaned.toLowerCase();
  if (
    (lower.includes('enable javascript') && words.length < 60) ||
    (lower.includes('404 not found') && words.length < 50) ||
    (lower.includes('access denied') && words.length < 60)
  ) {
    return { lowQuality: true, reason: 'Error or JavaScript gate page' };
  }
  return { lowQuality: false };
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)));
}

export function extractTextFromHtml(html: string): { title: string; text: string; links: string[] } {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = decodeHtmlEntities((titleMatch?.[1] || '').replace(/<[^>]+>/g, '').trim());

  const links: string[] = [];
  const hrefRegex = /<a\s+[^>]*href=["']([^"'#]+)["'][^>]*>/gi;
  let m: RegExpExecArray | null;
  while ((m = hrefRegex.exec(html)) !== null) {
    if (m[1]) links.push(m[1].trim());
  }

  let body = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
    .replace(/<footer[\s\S]*?<\/footer>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ');

  body = body
    .replace(/<\/(h[1-6]|p|div|li|tr|section|article|blockquote|pre)>/gi, '\n\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');

  const text = sanitizeDocumentText(decodeHtmlEntities(body));
  return { title, text, links: Array.from(new Set(links)) };
}

/**
 * Minimal, dependency-free ZIP reader for extracting PPTX slide XML files.
 */
function readZipEntries(buffer: Buffer): Array<{ name: string; data: Buffer }> {
  const entries: Array<{ name: string; data: Buffer }> = [];
  // Find End of Central Directory (EOCD: 0x06054b50)
  let eocdOffset = -1;
  for (let i = buffer.length - 22; i >= Math.max(0, buffer.length - 65557); i--) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) return entries;

  const cdSize = buffer.readUInt32LE(eocdOffset + 12);
  const cdOffset = buffer.readUInt32LE(eocdOffset + 16);
  let pos = cdOffset;
  const end = cdOffset + cdSize;

  while (pos + 46 <= end && pos + 46 <= buffer.length) {
    if (buffer.readUInt32LE(pos) !== 0x02014b50) break;
    const method = buffer.readUInt16LE(pos + 10);
    const compressedSize = buffer.readUInt32LE(pos + 20);
    const nameLen = buffer.readUInt16LE(pos + 28);
    const extraLen = buffer.readUInt16LE(pos + 30);
    const commentLen = buffer.readUInt16LE(pos + 32);
    const localHeaderOffset = buffer.readUInt32LE(pos + 42);
    const name = buffer.toString('utf-8', pos + 46, pos + 46 + nameLen);
    pos += 46 + nameLen + extraLen + commentLen;

    if (localHeaderOffset + 30 > buffer.length) continue;
    if (buffer.readUInt32LE(localHeaderOffset) !== 0x04034b50) continue;
    const localNameLen = buffer.readUInt16LE(localHeaderOffset + 26);
    const localExtraLen = buffer.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const compressedData = buffer.subarray(dataStart, dataStart + compressedSize);

    try {
      if (method === 0) {
        entries.push({ name, data: Buffer.from(compressedData) });
      } else if (method === 8) {
        entries.push({ name, data: zlib.inflateRawSync(compressedData) });
      }
    } catch {
      // skip corrupt entry
    }
  }
  return entries;
}

export function extractTextFromPptxBuffer(buffer: Buffer): string {
  const entries = readZipEntries(buffer);
  const slideEntries = entries
    .filter((e) => /^ppt\/slides\/slide\d+\.xml$/i.test(e.name))
    .sort((a, b) => {
      const na = Number(a.name.match(/slide(\d+)\.xml/i)?.[1] || 0);
      const nb = Number(b.name.match(/slide(\d+)\.xml/i)?.[1] || 0);
      return na - nb;
    });

  if (slideEntries.length === 0) {
    throw new Error('No slides found in PPTX archive');
  }

  const sections: string[] = [];
  for (const slide of slideEntries) {
    const slideNum = slide.name.match(/slide(\d+)\.xml/i)?.[1] || '?';
    const xml = slide.data.toString('utf-8');
    const texts: string[] = [];
    const tagRegex = /<a:t[^>]*>([\s\S]*?)<\/a:t>/gi;
    let m: RegExpExecArray | null;
    while ((m = tagRegex.exec(xml)) !== null) {
      const val = decodeHtmlEntities(m[1]).trim();
      if (val) texts.push(val);
    }
    if (texts.length > 0) {
      const [slideTitle, ...rest] = texts;
      sections.push(`Slide ${slideNum}: ${slideTitle}\n${rest.join(' ')}`.trim());
    }
  }

  return sanitizeDocumentText(sections.join('\n\n'));
}

export async function extractTextFromBuffer(buffer: Buffer, fileName: string): Promise<string> {
  const name = fileName.toLowerCase();

  if (name.endsWith('.txt') || name.endsWith('.md') || name.endsWith('.csv')) {
    return sanitizeDocumentText(buffer.toString('utf-8'));
  }

  if (name.endsWith('.html') || name.endsWith('.htm')) {
    return extractTextFromHtml(buffer.toString('utf-8')).text;
  }

  if (name.endsWith('.pptx')) {
    return extractTextFromPptxBuffer(buffer);
  }

  if (name.endsWith('.ppt')) {
    // Legacy binary .ppt: extract printable ASCII/UTF-8 runs as best-effort fallback
    const raw = buffer.toString('latin1').replace(/[^\x20-\x7E\n\r]/g, ' ');
    const runs = (raw.match(/[A-Za-z0-9 ,.;:?!()\-/'"]{12,}/g) || []).join('\n');
    const cleaned = sanitizeDocumentText(runs);
    if (!cleaned) throw new Error('Legacy binary .ppt could not be parsed; convert to .pptx or .pdf');
    return cleaned;
  }

  if (name.endsWith('.pdf')) {
    const mod: any = await import('pdf-parse');
    const PDFParse = mod.PDFParse || mod.default?.PDFParse;
    if (PDFParse) {
      const parser = new PDFParse({ data: buffer });
      try {
        const result = await parser.getText();
        return sanitizeDocumentText(result?.text || '');
      } finally {
        await parser.destroy?.();
      }
    }
    const pdfParse = mod.default || mod;
    const data = await pdfParse(buffer);
    return sanitizeDocumentText(data?.text || '');
  }

  if (name.endsWith('.docx')) {
    const mammoth: any = await import('mammoth');
    const result = await mammoth.extractRawText({ buffer });
    return sanitizeDocumentText(result?.value || '');
  }

  if (name.endsWith('.doc')) {
    const raw = buffer.toString('latin1').replace(/[^\x20-\x7E\n\r]/g, ' ');
    const runs = (raw.match(/[A-Za-z0-9 ,.;:?!()\-/'"]{12,}/g) || []).join('\n');
    const cleaned = sanitizeDocumentText(runs);
    if (!cleaned) throw new Error('Legacy binary .doc could not be parsed; convert to .docx or .pdf');
    return cleaned;
  }

  throw new Error('Unsupported file type. Supported: PDF, PPTX, PPT, DOCX, DOC, TXT, MD, CSV, HTML');
}
