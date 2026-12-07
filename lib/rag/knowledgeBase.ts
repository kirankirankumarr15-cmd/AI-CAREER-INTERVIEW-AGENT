import 'server-only';

import crypto from 'crypto';
import { createClient } from '@/utils/supabase/server';
import { createClient as createSupabaseAdmin } from '@supabase/supabase-js';
import { generateEmbedding, getEmbeddingConfig } from './embeddings';

export type KnowledgeCategory =
  | 'Programming Languages'
  | 'Data Structures and Algorithms'
  | 'Databases'
  | 'Computer Science Fundamentals'
  | 'Web Development'
  | 'HR Interview'
  | 'Company Preparation'
  | 'General';

export interface KnowledgeDocumentInput {
  title: string;
  category: string;
  topic?: string;
  jobRole?: string;
  company?: string;
  sourceUrl?: string;
  sourceType?: string;
  fileName?: string;
  fileType?: string;
  fileSizeBytes?: number;
  lastVerifiedDate?: string;
  metadata?: Record<string, any>;
}

export interface RetrievalFilters {
  category?: string;
  topic?: string;
  company?: string;
  jobRole?: string;
  sourceType?: string;
}

function getAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (url && key) return createSupabaseAdmin(url, key, { auth: { persistSession: false } });
  return null;
}

async function getDbClient(preferAdmin = false) {
  if (preferAdmin) {
    const admin = getAdminClient();
    if (admin) return admin;
  }
  return await createClient();
}

function cleanText(text: string): string {
  return (text || '')
    .replace(/\r\n/g, '\n')
    .replace(/\u0000/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function chunkText(text: string, maxChars = 1400, overlap = 180): string[] {
  const cleaned = cleanText(text);
  if (!cleaned) return [];
  const paragraphs = cleaned.split(/\n\n+/);
  const chunks: string[] = [];
  let current = '';

  const pushCurrent = () => {
    const c = current.trim();
    if (c) chunks.push(c);
    current = '';
  };

  for (const para of paragraphs) {
    const p = para.trim();
    if (!p) continue;
    if (p.length > maxChars) {
      pushCurrent();
      for (let i = 0; i < p.length; i += (maxChars - overlap)) {
        const part = p.slice(i, i + maxChars).trim();
        if (part) chunks.push(part);
        if (i + maxChars >= p.length) break;
      }
      continue;
    }
    if ((current + '\n\n' + p).trim().length > maxChars) {
      pushCurrent();
      current = p;
    } else {
      current = current ? `${current}\n\n${p}` : p;
    }
  }
  pushCurrent();

  // add overlap context
  if (chunks.length <= 1) return chunks;
  return chunks.map((c, i) => {
    if (i === 0) return c;
    const prevTail = chunks[i - 1].slice(-overlap).trim();
    return prevTail ? `${prevTail}\n${c}`.trim() : c;
  });
}

function hashContent(text: string): string {
  return crypto.createHash('sha256').update(cleanText(text)).digest('hex');
}

export async function extractTextFromFile(file: File | Blob, fileName: string): Promise<string> {
  const name = fileName.toLowerCase();
  const buffer = Buffer.from(await file.arrayBuffer());

  if (name.endsWith('.txt') || name.endsWith('.md') || name.endsWith('.csv')) {
    return cleanText(buffer.toString('utf-8'));
  }

  if (name.endsWith('.pdf')) {
    try {
      const mod: any = await import('pdf-parse');
      const PDFParse = mod.PDFParse || mod.default?.PDFParse;
      if (PDFParse) {
        const parser = new PDFParse({ data: buffer });
        const result = await parser.getText();
        await parser.destroy?.();
        return cleanText(result?.text || '');
      }
      const pdfParse = mod.default || mod;
      const data = await pdfParse(buffer);
      return cleanText(data?.text || '');
    } catch (err) {
      console.error('[RAG] PDF extraction failed:', err);
      throw new Error('Failed to extract text from PDF');
    }
  }

  if (name.endsWith('.docx')) {
    try {
      const mammoth: any = await import('mammoth');
      const result = await mammoth.extractRawText({ buffer });
      return cleanText(result?.value || '');
    } catch (err) {
      console.error('[RAG] DOCX extraction failed:', err);
      throw new Error('Failed to extract text from DOCX');
    }
  }

  throw new Error('Unsupported file type. Supported: PDF, DOCX, TXT, MD, CSV');
}

export async function ingestKnowledgeDocument(params: {
  input: KnowledgeDocumentInput;
  content: string;
  uploadedBy?: string | null;
}) {
  const { input } = params;
  const content = cleanText(params.content);
  if (!content) throw new Error('Document content is empty after extraction/cleaning');

  const contentHash = hashContent(`${input.title}\n${content}`);
  const db = await getDbClient(true);

  // Duplicate check
  const { data: existing } = await (db as any)
    .from('knowledge_documents')
    .select('id, title, status, chunk_count')
    .eq('content_hash', contentHash)
    .maybeSingle();
  if (existing) {
    return { duplicate: true, document: existing, message: 'Duplicate document detected (same content hash). Skipped.' };
  }

  // Create document record
  const docRow = {
    title: input.title,
    category: input.category || 'General',
    topic: input.topic || null,
    job_role: input.jobRole || null,
    company: input.company || null,
    source_url: input.sourceUrl || null,
    source_type: input.sourceType || 'upload',
    file_name: input.fileName || null,
    file_type: input.fileType || null,
    file_size_bytes: input.fileSizeBytes || null,
    content_hash: contentHash,
    status: 'processing',
    uploaded_by: params.uploadedBy || null,
    last_verified_date: input.lastVerifiedDate || null,
    metadata: input.metadata || {},
    updated_at: new Date().toISOString(),
  };

  const { data: inserted, error: insertErr } = await (db as any)
    .from('knowledge_documents')
    .insert(docRow)
    .select('*')
    .single();
  if (insertErr || !inserted) throw new Error(insertErr?.message || 'Failed to create knowledge document record');

  try {
    const chunks = chunkText(content);
    if (chunks.length === 0) throw new Error('No chunks generated from document');
    const limitedChunks = chunks.slice(0, 60); // safety limit

    const rows: any[] = [];
    for (let i = 0; i < limitedChunks.length; i++) {
      const chunkContent = limitedChunks[i];
      const embedding = await generateEmbedding(chunkContent);
      rows.push({
        document_id: inserted.id,
        chunk_index: i,
        content: chunkContent,
        token_estimate: Math.ceil(chunkContent.length / 4),
        embedding,
        category: input.category || 'General',
        topic: input.topic || null,
        job_role: input.jobRole || null,
        company: input.company || null,
        source_url: input.sourceUrl || null,
        source_type: input.sourceType || 'upload',
        document_title: input.title,
        metadata: { ...(input.metadata || {}), chunk_index: i },
        updated_at: new Date().toISOString(),
      });
    }

    const { error: chunkErr } = await (db as any).from('knowledge_chunks').insert(rows);
    if (chunkErr) throw new Error(chunkErr.message || 'Failed to store knowledge chunks');

    await (db as any).from('knowledge_documents').update({
      status: 'indexed',
      chunk_count: rows.length,
      error_message: null,
      updated_at: new Date().toISOString(),
    }).eq('id', inserted.id);

    return {
      duplicate: false,
      document: { ...inserted, status: 'indexed', chunk_count: rows.length },
      chunksIndexed: rows.length,
      embedding: getEmbeddingConfig(),
    };
  } catch (err: any) {
    await (db as any).from('knowledge_documents').update({
      status: 'failed',
      error_message: err?.message || 'Ingestion failed',
      updated_at: new Date().toISOString(),
    }).eq('id', inserted.id);
    throw err;
  }
}

export async function retrieveKnowledge(params: {
  query: string;
  filters?: RetrievalFilters;
  matchCount?: number;
  minSimilarity?: number;
}) {
  const query = (params.query || '').trim();
  if (!query) return { results: [], query, filters: params.filters || {}, embedding: getEmbeddingConfig() };

  const started = Date.now();
  const embedding = await generateEmbedding(query);
  const db = await getDbClient(false);
  const filters = params.filters || {};
  const matchCount = Math.max(1, Math.min(params.matchCount ?? 6, 12));
  const minSimilarity = params.minSimilarity ?? 0.45;

  // Prefer hybrid search if hardening migration is applied; fallback to vector-only.
  let data: any[] | null = null;
  let error: any = null;
  let mode: 'hybrid' | 'vector' = 'hybrid';
  const hybrid = await (db as any).rpc('match_knowledge_chunks_hybrid', {
    query_embedding: embedding,
    query_text: query,
    match_count: matchCount,
    filter_category: filters.category || null,
    filter_topic: filters.topic || null,
    filter_company: filters.company || null,
    filter_job_role: filters.jobRole || null,
    filter_source_type: filters.sourceType || null,
  });
  data = hybrid.data; error = hybrid.error;
  if (error) {
    mode = 'vector';
    const vec = await (db as any).rpc('match_knowledge_chunks', {
      query_embedding: embedding,
      match_count: matchCount,
      filter_category: filters.category || null,
      filter_topic: filters.topic || null,
      filter_company: filters.company || null,
      filter_job_role: filters.jobRole || null,
      filter_source_type: filters.sourceType || null,
    });
    data = vec.data; error = vec.error;
  }
  if (error) throw new Error(error.message || 'Knowledge retrieval failed');

  const results = (data || [])
    .filter((r: any) => typeof r.similarity !== 'number' || r.similarity >= minSimilarity)
    .map((r: any) => ({
      id: r.id,
      documentId: r.document_id,
      chunkIndex: r.chunk_index,
      content: r.content,
      category: r.category,
      topic: r.topic,
      jobRole: r.job_role,
      company: r.company,
      sourceUrl: r.source_url,
      sourceType: r.source_type,
      documentTitle: r.document_title,
      similarity: r.similarity,
      textRank: r.text_rank ?? null,
      hybridScore: r.hybrid_score ?? r.similarity,
      metadata: r.metadata || {},
    }));

  console.info('[RAG] retrieval', { mode, query: query.slice(0, 80), matchCount, returned: results.length, ms: Date.now() - started });
  return { results, query, filters, embedding: getEmbeddingConfig(), matchCount, mode, latencyMs: Date.now() - started };
}

export function buildKnowledgeContext(results: Array<{ content: string; documentTitle?: string; topic?: string; category?: string; sourceUrl?: string; similarity?: number }>, maxChars = 3500) {
  let out = '';
  for (let i = 0; i < results.length; i++) {
    const r = results[i];
    const header = `[Source ${i + 1}] ${r.documentTitle || 'Knowledge'}${r.topic ? ` | ${r.topic}` : ''}${r.category ? ` | ${r.category}` : ''}${r.sourceUrl ? ` | ${r.sourceUrl}` : ''}`;
    const block = `${header}\n${r.content}\n\n`;
    if ((out + block).length > maxChars) break;
    out += block;
  }
  return out.trim();
}

export async function listKnowledgeDocuments(limit = 200) {
  const db = await getDbClient(true);
  const q = (db as any).from('knowledge_documents').select('*').order('created_at', { ascending: false }).limit(limit);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return (data || []).map((d: any) => ({
    ...d,
    verification_status: d.verification_status || d.metadata?.verificationStatus || 'unverified',
  }));
}

export async function updateKnowledgeDocument(id: string, patch: any) {
  const db = await getDbClient(true);
  const updates: any = { updated_at: new Date().toISOString() };
  const map: Record<string, string> = {
    title: 'title', category: 'category', topic: 'topic', jobRole: 'job_role', company: 'company',
    sourceUrl: 'source_url', sourceType: 'source_type', lastVerifiedDate: 'last_verified_date', status: 'status',
    verificationStatus: 'verification_status', verificationNotes: 'verification_notes',
  };
  for (const [k, col] of Object.entries(map)) {
    if (patch[k] !== undefined) updates[col] = patch[k] === '' ? null : patch[k];
  }
  const { data: existingDoc } = await (db as any).from('knowledge_documents').select('metadata,version,verification_status').eq('id', id).maybeSingle();
  if (patch.metadata && typeof patch.metadata === 'object') {
    updates.metadata = { ...(existingDoc?.metadata || {}), ...patch.metadata };
  }
  if (patch.bumpVersion) updates.version = (existingDoc?.version || 1) + 1;
  if (updates.verification_status === 'verified') { updates.verified_at = new Date().toISOString(); if (patch.verifiedBy) updates.verified_by = patch.verifiedBy; }
  if (updates.verification_status && updates.verification_status !== 'verified') { updates.verified_at = null; }

  // If content is provided, reindex safely: build new chunks, insert, then swap.
  if (typeof patch.content === 'string' && patch.content.trim()) {
    return await reindexKnowledgeDocument(id, { ...patch, ...updatesInputFromPatch(patch) }, patch.content, patch.updatedBy);
  }

  const { data, error } = await (db as any).from('knowledge_documents').update(updates).eq('id', id).select('*').single();
  if (error) throw new Error(error.message);
  return { document: data };
}

function updatesInputFromPatch(patch: any): Partial<KnowledgeDocumentInput> {
  return {
    title: patch.title, category: patch.category, topic: patch.topic, jobRole: patch.jobRole,
    company: patch.company, sourceUrl: patch.sourceUrl, sourceType: patch.sourceType,
    lastVerifiedDate: patch.lastVerifiedDate, metadata: patch.metadata,
  };
}

async function reindexKnowledgeDocument(id: string, inputPatch: Partial<KnowledgeDocumentInput>, content: string, updatedBy?: string | null) {
  const db = await getDbClient(true);
  const { data: doc, error: docErr } = await (db as any).from('knowledge_documents').select('*').eq('id', id).single();
  if (docErr || !doc) throw new Error(docErr?.message || 'Document not found');

  const merged: KnowledgeDocumentInput = {
    title: inputPatch.title ?? doc.title,
    category: inputPatch.category ?? doc.category,
    topic: inputPatch.topic ?? doc.topic ?? undefined,
    jobRole: inputPatch.jobRole ?? doc.job_role ?? undefined,
    company: inputPatch.company ?? doc.company ?? undefined,
    sourceUrl: inputPatch.sourceUrl ?? doc.source_url ?? undefined,
    sourceType: inputPatch.sourceType ?? doc.source_type ?? 'upload',
    fileName: doc.file_name ?? undefined,
    fileType: doc.file_type ?? undefined,
    fileSizeBytes: doc.file_size_bytes ?? undefined,
    lastVerifiedDate: inputPatch.lastVerifiedDate ?? doc.last_verified_date ?? undefined,
    metadata: { ...(doc.metadata || {}), ...(inputPatch.metadata || {}) },
  };
  const clean = cleanText(content);
  if (!clean) throw new Error('Document content is empty');
  const newHash = hashContent(`${merged.title}\n${clean}`);

  // Mark processing but keep old chunks until new ones are stored
  await (db as any).from('knowledge_documents').update({ status: 'processing', error_message: null, updated_at: new Date().toISOString() }).eq('id', id);

  try {
    const chunks = chunkText(clean).slice(0, 60);
    if (!chunks.length) throw new Error('No chunks generated from document');
    const rows: any[] = [];
    for (let i = 0; i < chunks.length; i++) {
      const chunkContent = chunks[i];
      const embedding = await generateEmbedding(chunkContent);
      rows.push({
        document_id: id,
        chunk_index: 100000 + i, // temp indexes to avoid unique conflict
        content: chunkContent,
        token_estimate: Math.ceil(chunkContent.length / 4),
        embedding,
        category: merged.category || 'General',
        topic: merged.topic || null,
        job_role: merged.jobRole || null,
        company: merged.company || null,
        source_url: merged.sourceUrl || null,
        source_type: merged.sourceType || 'upload',
        document_title: merged.title,
        metadata: { ...(merged.metadata || {}), chunk_index: i, version: (doc.version || 1) + 1 },
        updated_at: new Date().toISOString(),
      });
    }

    const { error: insErr } = await (db as any).from('knowledge_chunks').insert(rows);
    if (insErr) throw new Error(insErr.message || 'Failed to store new chunks');

    // Delete old chunks and renumber new ones
    const { error: delOldErr } = await (db as any).from('knowledge_chunks').delete().eq('document_id', id).lt('chunk_index', 100000);
    if (delOldErr) throw new Error(delOldErr.message || 'Failed to remove old chunks');

    // Renumber temp chunks
    for (let i = 0; i < rows.length; i++) {
      await (db as any).from('knowledge_chunks').update({ chunk_index: i }).eq('document_id', id).eq('chunk_index', 100000 + i);
    }

    const { data: updated, error: upErr } = await (db as any).from('knowledge_documents').update({
      title: merged.title, category: merged.category, topic: merged.topic || null, job_role: merged.jobRole || null,
      company: merged.company || null, source_url: merged.sourceUrl || null, source_type: merged.sourceType || doc.source_type,
      content_hash: newHash, status: 'indexed', chunk_count: rows.length, error_message: null,
      version: (doc.version || 1) + 1, last_verified_date: merged.lastVerifiedDate || doc.last_verified_date,
      metadata: { ...(merged.metadata || {}), last_reindexed_at: new Date().toISOString(), last_reindexed_by: updatedBy || null },
      updated_at: new Date().toISOString(),
    }).eq('id', id).select('*').single();
    if (upErr) throw new Error(upErr.message);

    return { document: updated, chunksIndexed: rows.length, reindexed: true };
  } catch (err: any) {
    // Cleanup temp chunks if any
    await (db as any).from('knowledge_chunks').delete().eq('document_id', id).gte('chunk_index', 100000);
    await (db as any).from('knowledge_documents').update({ status: 'failed', error_message: err?.message || 'Reindex failed', updated_at: new Date().toISOString() }).eq('id', id);
    throw err;
  }
}

export async function reprocessKnowledgeDocument(id: string, requestedBy?: string | null) {
  const db = await getDbClient(true);
  const { data: doc, error } = await (db as any).from('knowledge_documents').select('*').eq('id', id).single();
  if (error || !doc) throw new Error(error?.message || 'Document not found');

  // Reconstruct content from existing chunks (ordered). For file-based docs without stored raw content, this is the safest fallback.
  const { data: chunks, error: chunkErr } = await (db as any)
    .from('knowledge_chunks')
    .select('chunk_index, content')
    .eq('document_id', id)
    .order('chunk_index', { ascending: true });
  if (chunkErr) throw new Error(chunkErr.message);
  const content = (chunks || []).map((c: any) => String(c.content || '')).join('\n\n').trim();
  if (!content) throw new Error('No existing chunk content available to reprocess. Please re-upload the document.');

  return await reindexKnowledgeDocument(id, {
    title: doc.title, category: doc.category, topic: doc.topic, jobRole: doc.job_role, company: doc.company,
    sourceUrl: doc.source_url, sourceType: doc.source_type, lastVerifiedDate: doc.last_verified_date, metadata: doc.metadata || {},
  }, content, requestedBy);
}

export async function deleteKnowledgeDocument(id: string) {
  const db = await getDbClient(true);
  // chunks cascade via FK, but be explicit for safety/auditability
  await (db as any).from('knowledge_chunks').delete().eq('document_id', id);
  const { error } = await (db as any).from('knowledge_documents').delete().eq('id', id);
  if (error) throw new Error(error.message);
  return { deleted: true, id };
}
