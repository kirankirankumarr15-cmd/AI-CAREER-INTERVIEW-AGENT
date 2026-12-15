import 'server-only';

import { GoogleGenerativeAI, type EmbedContentRequest } from '@google/generative-ai';

const GEMINI_EMBEDDING_MODEL = process.env.GEMINI_EMBEDDING_MODEL || 'gemini-embedding-001';
const OPENAI_EMBEDDING_MODEL = 'text-embedding-3-small';
const EMBEDDING_DIM = 1536;
const GEMINI_BATCH_SIZE = 50;

export function getEmbeddingConfig() {
  const provider = process.env.OPENAI_API_KEY ? 'openai' : 'gemini';
  return {
    provider,
    model: provider === 'openai' ? OPENAI_EMBEDDING_MODEL : GEMINI_EMBEDDING_MODEL,
    dimensions: EMBEDDING_DIM,
  };
}

function assertEmbeddingBatch(embeddings: number[][], expectedCount: number): number[][] {
  if (embeddings.length !== expectedCount) {
    throw new Error(`Embedding provider returned ${embeddings.length} vectors for ${expectedCount} inputs`);
  }
  for (const embedding of embeddings) {
    if (embedding.length !== EMBEDDING_DIM) {
      throw new Error(`Invalid embedding dimension: expected ${EMBEDDING_DIM}, got ${embedding.length}`);
    }
  }
  return embeddings;
}

export async function generateEmbeddings(values: string[], timeoutMs = 30_000): Promise<number[][]> {
  const texts = values.map((value) => (value || '').trim().slice(0, 8000));
  if (texts.some((text) => !text)) throw new Error('Cannot embed empty content');
  if (texts.length === 0) return [];

  const config = getEmbeddingConfig();
  if (config.provider === 'openai') {
    const { embedMany } = await import('ai');
    const { openai } = await import('@ai-sdk/openai');
    const { embeddings } = await embedMany({
      model: openai.embedding(OPENAI_EMBEDDING_MODEL),
      values: texts,
      maxRetries: 1,
      abortSignal: AbortSignal.timeout(timeoutMs),
      maxParallelCalls: 2,
    });
    return assertEmbeddingBatch(embeddings, texts.length);
  }

  const geminiKey = process.env.GEMINI_API_KEY;
  if (!geminiKey) throw new Error('No embedding provider configured (GEMINI_API_KEY/OPENAI_API_KEY missing)');

  const model = new GoogleGenerativeAI(geminiKey).getGenerativeModel({ model: GEMINI_EMBEDDING_MODEL });
  const embeddings: number[][] = [];

  for (let offset = 0; offset < texts.length; offset += GEMINI_BATCH_SIZE) {
    const batch = texts.slice(offset, offset + GEMINI_BATCH_SIZE);
    const requests = batch.map((text) => ({
      content: { role: 'user' as const, parts: [{ text }] },
      outputDimensionality: EMBEDDING_DIM,
    }));
    const result = await model.batchEmbedContents(
      { requests: requests as EmbedContentRequest[] },
      { timeout: timeoutMs }
    );
    embeddings.push(...result.embeddings.map((item) => item.values || []));
  }

  return assertEmbeddingBatch(embeddings, texts.length);
}

export async function generateEmbedding(text: string, timeoutMs = 10_000): Promise<number[]> {
  const [embedding] = await generateEmbeddings([text], timeoutMs);
  return embedding;
}
