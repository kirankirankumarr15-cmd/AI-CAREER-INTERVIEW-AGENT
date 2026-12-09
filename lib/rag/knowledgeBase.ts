import 'server-only';

import crypto from 'crypto';
import { createClient } from '@/utils/supabase/server';
import { createClient as createSupabaseAdmin } from '@supabase/supabase-js';
import { generateEmbedding, getEmbeddingConfig } from './embeddings';
import { extractTextFromBuffer, sanitizeDocumentText } from './extractors';
import { categorizeContent } from './categories';
import { localKnowledgeStore } from './localStore';

export type KnowledgeCategory =
  | 'Programming Languages'
  | 'Data Structures and Algorithms'
  | 'Databases'
  | 'Computer Science Fundamentals'
  | 'Web Development'
  | 'HR Interview'
  | 'Company Preparation'
  | 'General'
  | string;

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

const EMBEDDING_VERSION = 'v1';

function getAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (url && key) return createSupabaseAdmin(url, key, { auth: { persistSession: false } });
  return null;
}

function hasSupabaseServiceRole() {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

function cleanText(text: string): string {
  return sanitizeDocumentText(text);
}

export function chunkText(text: string, maxChars = 1400, overlap = 180): string[] {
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
      for (let i = 0; i < p.length; i += maxChars - overlap) {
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
  const buffer = Buffer.from(await file.arrayBuffer());
  return extractTextFromBuffer(buffer, fileName);
}

export async function ingestKnowledgeDocument(params: {
  input: KnowledgeDocumentInput;
  content: string;
  uploadedBy?: string | null;
}) {
  const { input } = params;
  const content = cleanText(params.content);
  if (!content) throw new Error('Document content is empty after extraction/cleaning');

  const resolvedCategory = categorizeContent(input.title, content, input.category);
  const contentHash = hashContent(`${input.title}\n${content}`);
  const embConfig = getEmbeddingConfig();

  // 1. Duplicate check in local SQLite store
  const existingLocal = localKnowledgeStore.findDocumentByHash(contentHash);
  if (existingLocal) {
    return {
      duplicate: true,
      document: existingLocal,
      message: 'Duplicate document detected (same content hash). Skipped.',
    };
  }

  // 2. Insert local document record
  const insertedLocal = localKnowledgeStore.insertDocument({
    title: input.title,
    category: resolvedCategory,
    topic: input.topic,
    jobRole: input.jobRole,
    company: input.company,
    sourceUrl: input.sourceUrl,
    sourceType: input.sourceType || 'upload',
    fileName: input.fileName,
    fileType: input.fileType,
    fileSizeBytes: input.fileSizeBytes,
    contentHash,
    status: 'processing',
    uploadedBy: params.uploadedBy || null,
    lastVerifiedDate: input.lastVerifiedDate || new Date().toISOString(),
    verificationStatus: input.metadata?.verificationStatus || 'unverified',
    metadata: input.metadata || {},
  });

  try {
    const chunks = chunkText(content).slice(0, 60);
    if (chunks.length === 0) throw new Error('No chunks generated from document');

    const localChunks: Array<{
      chunkIndex: number;
      content: string;
      embedding: number[] | null;
      embeddingModel: string;
      embeddingVersion: string;
      category: string;
      topic?: string;
      jobRole?: string;
      company?: string;
      sourceUrl?: string;
      sourceType?: string;
      documentTitle: string;
      metadata?: Record<string, any>;
    }> = [];

    for (let i = 0; i < chunks.length; i++) {
      const chunkContent = chunks[i];
      let embedding: number[] | null = null;
      try {
        embedding = await generateEmbedding(chunkContent);
      } catch (embErr) {
        console.warn(`[RAG] Embedding warning on chunk ${i}:`, embErr instanceof Error ? embErr.message : embErr);
      }
      localChunks.push({
        chunkIndex: i,
        content: chunkContent,
        embedding,
        embeddingModel: embConfig.model,
        embeddingVersion: EMBEDDING_VERSION,
        category: resolvedCategory,
        topic: input.topic,
        jobRole: input.jobRole,
        company: input.company,
        sourceUrl: input.sourceUrl,
        sourceType: input.sourceType || 'upload',
        documentTitle: input.title,
        metadata: {
          ...(input.metadata || {}),
          chunk_index: i,
          embedding_model: embConfig.model,
          embedding_version: EMBEDDING_VERSION,
        },
      });
    }

    localKnowledgeStore.saveChunksAndEmbeddings({
      documentId: insertedLocal.id,
      chunks: localChunks,
    });

    // 3. Best-effort sync to Supabase if service role is configured
    if (hasSupabaseServiceRole()) {
      try {
        const db = getAdminClient();
        if (db) {
          const { data: existingCloud } = await (db as any)
            .from('knowledge_documents')
            .select('id')
            .eq('content_hash', contentHash)
            .maybeSingle();

          if (!existingCloud) {
            const { data: cloudDoc } = await (db as any)
              .from('knowledge_documents')
              .insert({
                title: input.title,
                category: resolvedCategory,
                topic: input.topic || null,
                job_role: input.jobRole || null,
                company: input.company || null,
                source_url: input.sourceUrl || null,
                source_type: input.sourceType || 'upload',
                file_name: input.fileName || null,
                file_type: input.fileType || null,
                file_size_bytes: input.fileSizeBytes || null,
                content_hash: contentHash,
                status: 'indexed',
                chunk_count: localChunks.length,
                last_verified_date: input.lastVerifiedDate || new Date().toISOString(),
                metadata: input.metadata || {},
              })
              .select('id')
              .single();

            if (cloudDoc?.id) {
              const cloudRows = localChunks
                .filter((c) => Array.isArray(c.embedding))
                .map((c) => ({
                  document_id: cloudDoc.id,
                  chunk_index: c.chunkIndex,
                  content: c.content,
                  token_estimate: Math.ceil(c.content.length / 4),
                  embedding: c.embedding,
                  category: c.category,
                  topic: c.topic || null,
                  job_role: c.jobRole || null,
                  company: c.company || null,
                  source_url: c.sourceUrl || null,
                  source_type: c.sourceType || 'upload',
                  document_title: c.documentTitle,
                  metadata: c.metadata || {},
                }));
              if (cloudRows.length > 0) {
                await (db as any).from('knowledge_chunks').insert(cloudRows);
              }
            }
          }
        }
      } catch (cloudErr) {
        console.warn('[RAG] Cloud Supabase sync skipped:', cloudErr instanceof Error ? cloudErr.message : cloudErr);
      }
    }

    return {
      duplicate: false,
      document: { ...insertedLocal, status: 'indexed', chunk_count: localChunks.length },
      chunksIndexed: localChunks.length,
      embeddingsGenerated: localChunks.filter((c) => c.embedding !== null).length,
      embedding: { ...embConfig, version: EMBEDDING_VERSION },
    };
  } catch (err: any) {
    localKnowledgeStore.markDocumentFailed(insertedLocal.id, err?.message || 'Ingestion failed');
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
  const embConfig = getEmbeddingConfig();
  if (!query) {
    return { results: [], query, filters: params.filters || {}, embedding: embConfig };
  }

  const started = Date.now();
  const filters = params.filters || {};
  const matchCount = Math.max(1, Math.min(params.matchCount ?? 5, 12));
  const minSimilarity = params.minSimilarity ?? 0.38;

  let queryEmbedding: number[] | null = null;
  try {
    queryEmbedding = await generateEmbedding(query);
  } catch (err) {
    console.warn('[RAG] Query embedding failed; using keyword retrieval:', err instanceof Error ? err.message : err);
  }

  // Try Supabase hybrid/vector RPC first if configured & embedding available
  if (hasSupabaseServiceRole() && queryEmbedding) {
    try {
      const db = await createClient();
      const hybrid = await (db as any).rpc('match_knowledge_chunks_hybrid', {
        query_embedding: queryEmbedding,
        query_text: query,
        match_count: matchCount,
        filter_category: filters.category || null,
        filter_topic: filters.topic || null,
        filter_company: filters.company || null,
        filter_job_role: filters.jobRole || null,
        filter_source_type: filters.sourceType || null,
      });
      if (!hybrid.error && Array.isArray(hybrid.data) && hybrid.data.length > 0) {
        const results = hybrid.data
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
        if (results.length > 0) {
          return { results, query, filters, embedding: embConfig, matchCount, mode: 'supabase_hybrid', latencyMs: Date.now() - started };
        }
      }
    } catch {
      // fall through to local SQLite hybrid search
    }
  }

  const localResults = localKnowledgeStore.hybridSearch({
    query,
    queryEmbedding,
    matchCount,
    minSimilarity,
    filters,
  });

  return {
    results: localResults,
    query,
    filters,
    embedding: embConfig,
    matchCount,
    mode: queryEmbedding ? 'local_hybrid' : 'local_keyword',
    latencyMs: Date.now() - started,
  };
}

export function buildKnowledgeContext(
  results: Array<{ content: string; documentTitle?: string; topic?: string; category?: string; sourceUrl?: string; similarity?: number }>,
  maxChars = 3500
) {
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
  return localKnowledgeStore.listDocuments(limit);
}

export async function updateKnowledgeDocument(id: string, patch: any) {
  const updated = localKnowledgeStore.updateDocument(id, patch);
  return { document: updated };
}

export async function reprocessKnowledgeDocument(id: string, requestedBy?: string | null) {
  const found = localKnowledgeStore.getDocumentWithChunks(id);
  if (!found) throw new Error('Document not found');
  const content = found.chunks.map((c: any) => String(c.content || '')).join('\n\n').trim();
  if (!content) throw new Error('No existing chunk content available to reprocess. Please re-upload the document.');

  const embConfig = getEmbeddingConfig();
  const chunks = chunkText(content).slice(0, 60);
  const rebuilt = [];
  for (let i = 0; i < chunks.length; i++) {
    let embedding: number[] | null = null;
    try {
      embedding = await generateEmbedding(chunks[i]);
    } catch {}
    rebuilt.push({
      chunkIndex: i,
      content: chunks[i],
      embedding,
      embeddingModel: embConfig.model,
      embeddingVersion: EMBEDDING_VERSION,
      category: found.doc.category || 'General',
      topic: found.doc.topic || undefined,
      jobRole: found.doc.job_role || undefined,
      company: found.doc.company || undefined,
      sourceUrl: found.doc.source_url || undefined,
      sourceType: found.doc.source_type || 'upload',
      documentTitle: found.doc.title,
      metadata: { ...(found.doc.metadata || {}), reprocessedBy: requestedBy || null },
    });
  }
  localKnowledgeStore.saveChunksAndEmbeddings({ documentId: id, chunks: rebuilt });
  return { document: localKnowledgeStore.getDocumentWithChunks(id)?.doc, chunksIndexed: rebuilt.length, reindexed: true };
}

export async function deleteKnowledgeDocument(id: string) {
  return localKnowledgeStore.deleteDocument(id);
}
