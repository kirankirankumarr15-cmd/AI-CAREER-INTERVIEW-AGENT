import 'server-only';
import crypto from 'crypto';
import { getSqliteDb } from '@/lib/db/nodeDb';
import { SEEDED_PUBLIC_SOURCES, type PublicKnowledgeSource } from '@/lib/research/sources';

function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || !b.length || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

function keywordOverlapScore(query: string, text: string): number {
  const tokens = Array.from(
    new Set(
      (query.toLowerCase().match(/[a-z0-9+#.]{2,}/g) || []).filter(
        (w) => !['the', 'and', 'for', 'with', 'what', 'how', 'why', 'explain', 'between'].includes(w)
      )
    )
  );
  if (tokens.length === 0) return 0;
  const hay = text.toLowerCase();
  let hits = 0;
  for (const t of tokens) {
    if (hay.includes(t)) hits += 1;
  }
  return hits / tokens.length;
}

export const localKnowledgeStore = {
  ensureSeededSources() {
    const db = getSqliteDb();
    const stmt = db.prepare(`
      INSERT OR IGNORE INTO knowledge_sources (
        id, name, domain, url, source_group, category, company,
        crawl_strategy, license, permission_status, verified, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
    `);
    for (const s of SEEDED_PUBLIC_SOURCES) {
      stmt.run(
        s.id,
        s.name,
        s.domain,
        s.url,
        s.group,
        s.category,
        s.company || null,
        s.crawlStrategy,
        s.license,
        s.permissionStatus,
        s.notes
      );
    }
  },

  listSources() {
    this.ensureSeededSources();
    const db = getSqliteDb();
    return db.prepare('SELECT * FROM knowledge_sources ORDER BY source_group ASC, name ASC').all() as any[];
  },

  updateSourceStatus(id: string, status: string, verified?: boolean) {
    this.ensureSeededSources();
    const db = getSqliteDb();
    if (typeof verified === 'boolean') {
      db.prepare('UPDATE knowledge_sources SET last_status = ?, last_checked_at = ?, verified = ?, updated_at = ? WHERE id = ?').run(
        status,
        new Date().toISOString(),
        verified ? 1 : 0,
        new Date().toISOString(),
        id
      );
    } else {
      db.prepare('UPDATE knowledge_sources SET last_status = ?, last_checked_at = ?, updated_at = ? WHERE id = ?').run(
        status,
        new Date().toISOString(),
        new Date().toISOString(),
        id
      );
    }
  },

  findDocumentByHash(contentHash: string) {
    const db = getSqliteDb();
    return db.prepare('SELECT * FROM knowledge_documents WHERE content_hash = ?').get(contentHash) as any | undefined;
  },

  findDocumentBySourceUrl(sourceUrl: string) {
    const db = getSqliteDb();
    return db.prepare('SELECT * FROM knowledge_documents WHERE source_url = ?').get(sourceUrl) as any | undefined;
  },

  insertDocument(doc: {
    id?: string;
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
    contentHash: string;
    status: string;
    uploadedBy?: string | null;
    lastVerifiedDate?: string;
    verificationStatus?: string;
    metadata?: Record<string, any>;
  }) {
    const db = getSqliteDb();
    const id = doc.id || crypto.randomUUID();
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO knowledge_documents (
        id, title, category, topic, job_role, company, source_url, source_type,
        file_name, file_type, file_size_bytes, content_hash, status, uploaded_by,
        upload_date, last_verified_date, verification_status, metadata, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      doc.title,
      doc.category || 'General',
      doc.topic || null,
      doc.jobRole || null,
      doc.company || null,
      doc.sourceUrl || null,
      doc.sourceType || 'upload',
      doc.fileName || null,
      doc.fileType || null,
      doc.fileSizeBytes || null,
      doc.contentHash,
      doc.status,
      doc.uploadedBy || null,
      now,
      doc.lastVerifiedDate || null,
      doc.verificationStatus || 'unverified',
      JSON.stringify(doc.metadata || {}),
      now,
      now
    );
    return db.prepare('SELECT * FROM knowledge_documents WHERE id = ?').get(id) as any;
  },

  saveChunksAndEmbeddings(params: {
    documentId: string;
    chunks: Array<{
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
    }>;
  }) {
    const db = getSqliteDb();
    const now = new Date().toISOString();
    const insChunk = db.prepare(`
      INSERT INTO knowledge_chunks (
        id, document_id, chunk_index, content, token_estimate, embedding,
        embedding_model, embedding_version, category, topic, job_role, company,
        source_url, source_type, document_title, metadata, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insEmb = db.prepare(`
      INSERT INTO knowledge_embeddings (
        id, chunk_id, document_id, embedding_model, embedding_version, dimensions, embedding, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare('DELETE FROM knowledge_embeddings WHERE document_id = ?').run(params.documentId);
      db.prepare('DELETE FROM knowledge_chunks WHERE document_id = ?').run(params.documentId);

      for (const c of params.chunks) {
        const chunkId = crypto.randomUUID();
        const serializedEmb = c.embedding ? JSON.stringify(c.embedding) : null;
        insChunk.run(
          chunkId,
          params.documentId,
          c.chunkIndex,
          c.content,
          Math.ceil(c.content.length / 4),
          serializedEmb,
          c.embeddingModel,
          c.embeddingVersion,
          c.category || 'General',
          c.topic || null,
          c.jobRole || null,
          c.company || null,
          c.sourceUrl || null,
          c.sourceType || 'upload',
          c.documentTitle,
          JSON.stringify(c.metadata || {}),
          now,
          now
        );
        if (c.embedding) {
          insEmb.run(
            crypto.randomUUID(),
            chunkId,
            params.documentId,
            c.embeddingModel,
            c.embeddingVersion,
            c.embedding.length,
            serializedEmb,
            now
          );
        }
      }

      db.prepare(`
        UPDATE knowledge_documents
        SET status = 'indexed', chunk_count = ?, error_message = NULL, updated_at = ?
        WHERE id = ?
      `).run(params.chunks.length, now, params.documentId);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  },

  markDocumentFailed(documentId: string, errorMessage: string) {
    const db = getSqliteDb();
    db.prepare('UPDATE knowledge_documents SET status = ?, error_message = ?, updated_at = ? WHERE id = ?').run(
      'failed',
      errorMessage,
      new Date().toISOString(),
      documentId
    );
  },

  listDocuments(limit = 200) {
    const db = getSqliteDb();
    const rows = db.prepare('SELECT * FROM knowledge_documents ORDER BY created_at DESC LIMIT ?').all(limit) as any[];
    return rows.map((r) => ({
      ...r,
      metadata: typeof r.metadata === 'string' ? JSON.parse(r.metadata || '{}') : (r.metadata || {}),
    }));
  },

  getDocumentWithChunks(id: string) {
    const db = getSqliteDb();
    const doc = db.prepare('SELECT * FROM knowledge_documents WHERE id = ?').get(id) as any;
    if (!doc) return null;
    const chunks = db.prepare('SELECT * FROM knowledge_chunks WHERE document_id = ? ORDER BY chunk_index ASC').all(id) as any[];
    return {
      doc: { ...doc, metadata: typeof doc.metadata === 'string' ? JSON.parse(doc.metadata || '{}') : (doc.metadata || {}) },
      chunks,
    };
  },

  updateDocument(id: string, patch: Record<string, any>) {
    const db = getSqliteDb();
    const map: Record<string, string> = {
      title: 'title',
      category: 'category',
      topic: 'topic',
      jobRole: 'job_role',
      company: 'company',
      sourceUrl: 'source_url',
      sourceType: 'source_type',
      lastVerifiedDate: 'last_verified_date',
      status: 'status',
      verificationStatus: 'verification_status',
      verificationNotes: 'verification_notes',
    };
    const sets: string[] = ['updated_at = ?'];
    const vals: any[] = [new Date().toISOString()];
    for (const [k, col] of Object.entries(map)) {
      if (patch[k] !== undefined) {
        sets.push(`${col} = ?`);
        vals.push(patch[k] === '' ? null : patch[k]);
      }
    }
    if (patch.metadata) {
      sets.push('metadata = ?');
      vals.push(JSON.stringify(patch.metadata));
    }
    vals.push(id);
    db.prepare(`UPDATE knowledge_documents SET ${sets.join(', ')} WHERE id = ?`).run(...vals);
    return db.prepare('SELECT * FROM knowledge_documents WHERE id = ?').get(id) as any;
  },

  deleteDocument(id: string) {
    const db = getSqliteDb();
    db.prepare('DELETE FROM knowledge_embeddings WHERE document_id = ?').run(id);
    db.prepare('DELETE FROM knowledge_chunks WHERE document_id = ?').run(id);
    db.prepare('DELETE FROM knowledge_documents WHERE id = ?').run(id);
    return { deleted: true, id };
  },

  hybridSearch(params: {
    query: string;
    queryEmbedding: number[] | null;
    matchCount?: number;
    minSimilarity?: number;
    filters?: {
      category?: string;
      topic?: string;
      company?: string;
      jobRole?: string;
      sourceType?: string;
    };
  }) {
    const db = getSqliteDb();
    const f = params.filters || {};
    let sql = `SELECT * FROM knowledge_chunks
      WHERE EXISTS (
        SELECT 1
        FROM knowledge_documents d
        WHERE d.id = knowledge_chunks.document_id AND d.status = 'indexed'
      )`;
    const args: any[] = [];
    if (f.category) { sql += ' AND LOWER(category) = LOWER(?)'; args.push(f.category); }
    if (f.topic) { sql += ' AND LOWER(topic) = LOWER(?)'; args.push(f.topic); }
    if (f.company) { sql += ' AND LOWER(company) = LOWER(?)'; args.push(f.company); }
    if (f.jobRole) { sql += ' AND LOWER(job_role) = LOWER(?)'; args.push(f.jobRole); }
    if (f.sourceType) { sql += ' AND LOWER(source_type) = LOWER(?)'; args.push(f.sourceType); }

    const rows = db.prepare(sql).all(...args) as any[];
    const matchCount = Math.max(1, Math.min(params.matchCount ?? 5, 12));
    const minSim = params.minSimilarity ?? 0.35;

    const scored = rows.map((r) => {
      let vecSim = 0;
      if (params.queryEmbedding && r.embedding) {
        try {
          const parsed = JSON.parse(r.embedding) as number[];
          vecSim = cosineSimilarity(params.queryEmbedding, parsed);
        } catch {}
      }
      const textRank = keywordOverlapScore(params.query, `${r.document_title || ''} ${r.topic || ''} ${r.content}`);
      const hybridScore = params.queryEmbedding && r.embedding ? vecSim * 0.72 + textRank * 0.28 : textRank;
      return {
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
        similarity: Number(hybridScore.toFixed(4)),
        textRank: Number(textRank.toFixed(4)),
        hybridScore: Number(hybridScore.toFixed(4)),
        metadata: typeof r.metadata === 'string' ? JSON.parse(r.metadata || '{}') : (r.metadata || {}),
      };
    });

    return scored
      .filter((r) => r.hybridScore >= minSim || r.textRank >= 0.25)
      .sort((a, b) => b.hybridScore - a.hybridScore)
      .slice(0, matchCount);
  },

  saveGeneratedQuestions(
    documentId: string | null,
    questions: Array<Record<string, any>>
  ) {
    const db = getSqliteDb();
    const now = new Date().toISOString();
    const stmt = db.prepare(`
      INSERT INTO generated_interview_questions (
        id, document_id, topic, subtopic, question, correct_answer, detailed_explanation,
        beginner_explanation, real_world_example, difficulty_level, expected_interview_level,
        question_type, related_concepts, keywords, programming_language, job_role, company,
        coding_details, original_source, source_url, license_metadata, is_ai_generated,
        validation_status, last_verified_date, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
    `);

    const ids: string[] = [];
    for (const q of questions) {
      const id = crypto.randomUUID();
      ids.push(id);
      stmt.run(
        id,
        documentId,
        q.topic,
        q.subtopic || 'Core Concepts',
        q.question,
        q.correctAnswer,
        q.detailedExplanation,
        q.beginnerExplanation,
        q.realWorldExample || null,
        q.difficultyLevel || 'Intermediate',
        q.expectedInterviewLevel || 'Fresher / Campus Placement',
        q.questionType || 'conceptual',
        JSON.stringify(q.relatedConcepts || []),
        JSON.stringify(q.keywords || []),
        q.programmingLanguage || null,
        q.jobRole || null,
        q.company || null,
        q.codingDetails ? JSON.stringify(q.codingDetails) : null,
        q.originalSource || null,
        q.sourceUrl || null,
        q.licenseMetadata || null,
        q.validationStatus || 'validated',
        now,
        now
      );
    }
    return ids;
  },

  listGeneratedQuestions(filters?: { topic?: string; company?: string; limit?: number }) {
    const db = getSqliteDb();
    let sql = 'SELECT * FROM generated_interview_questions WHERE 1=1';
    const args: any[] = [];
    if (filters?.topic) { sql += ' AND LOWER(topic) = LOWER(?)'; args.push(filters.topic); }
    if (filters?.company) { sql += ' AND LOWER(company) = LOWER(?)'; args.push(filters.company); }
    sql += ' ORDER BY created_at DESC LIMIT ?';
    args.push(filters?.limit ?? 100);
    return (db.prepare(sql).all(...args) as any[]).map((r) => ({
      ...r,
      relatedConcepts: JSON.parse(r.related_concepts || '[]'),
      keywords: JSON.parse(r.keywords || '[]'),
      codingDetails: r.coding_details ? JSON.parse(r.coding_details) : null,
    }));
  },

  createIngestionJob(params: {
    jobType: string;
    sourceId?: string;
    targetUrl?: string;
    triggeredBy?: string | null;
  }) {
    const db = getSqliteDb();
    const id = `job_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO ingestion_jobs (id, job_type, status, source_id, target_url, triggered_by, started_at)
      VALUES (?, ?, 'running', ?, ?, ?, ?)
    `).run(id, params.jobType, params.sourceId || null, params.targetUrl || null, params.triggeredBy || null, now);
    return id;
  },

  finishIngestionJob(
    id: string,
    result: {
      status: 'completed' | 'failed';
      discovered?: number;
      indexed?: number;
      skipped?: number;
      failed?: number;
      errorMessage?: string;
      logs?: string[];
    }
  ) {
    const db = getSqliteDb();
    db.prepare(`
      UPDATE ingestion_jobs
      SET status = ?, documents_discovered = ?, documents_indexed = ?, documents_skipped = ?,
          documents_failed = ?, error_message = ?, logs = ?, completed_at = ?
      WHERE id = ?
    `).run(
      result.status,
      result.discovered ?? 0,
      result.indexed ?? 0,
      result.skipped ?? 0,
      result.failed ?? 0,
      result.errorMessage || null,
      JSON.stringify(result.logs || []),
      new Date().toISOString(),
      id
    );
  },

  listIngestionJobs(limit = 30) {
    const db = getSqliteDb();
    return (db.prepare('SELECT * FROM ingestion_jobs ORDER BY started_at DESC LIMIT ?').all(limit) as any[]).map((r) => ({
      ...r,
      logs: JSON.parse(r.logs || '[]'),
    }));
  },

  getStats() {
    this.ensureSeededSources();
    const db = getSqliteDb();
    const totalDocs = (db.prepare('SELECT COUNT(*) as c FROM knowledge_documents').get() as any)?.c || 0;
    const indexedDocs = (db.prepare("SELECT COUNT(*) as c FROM knowledge_documents WHERE status = 'indexed'").get() as any)?.c || 0;
    const failedDocs = (db.prepare("SELECT COUNT(*) as c FROM knowledge_documents WHERE status = 'failed'").get() as any)?.c || 0;
    const totalChunks = (db.prepare('SELECT COUNT(*) as c FROM knowledge_chunks').get() as any)?.c || 0;
    const totalEmbeddings = (db.prepare('SELECT COUNT(*) as c FROM knowledge_embeddings').get() as any)?.c || 0;
    const totalQuestions = (db.prepare('SELECT COUNT(*) as c FROM generated_interview_questions').get() as any)?.c || 0;
    const totalSources = (db.prepare('SELECT COUNT(*) as c FROM knowledge_sources').get() as any)?.c || 0;
    return { totalDocs, indexedDocs, failedDocs, totalChunks, totalEmbeddings, totalQuestions, totalSources };
  },
};
