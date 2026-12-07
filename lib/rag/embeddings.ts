import 'server-only';

import { GoogleGenerativeAI } from '@google/generative-ai';

const EMBEDDING_MODEL = process.env.GEMINI_EMBEDDING_MODEL || 'gemini-embedding-001';
const EMBEDDING_DIM = 1536;

export function getEmbeddingConfig() {
  return { model: EMBEDDING_MODEL, dimensions: EMBEDDING_DIM };
}

export async function generateEmbedding(text: string): Promise<number[]> {
  const content = (text || '').trim().slice(0, 8000);
  if (!content) throw new Error('Cannot embed empty content');

  const geminiKey = process.env.GEMINI_API_KEY;
  const openaiKey = process.env.OPENAI_API_KEY;

  if (openaiKey) {
    try {
      const { embed } = await import('ai');
      const { openai } = await import('@ai-sdk/openai');
      const { embedding } = await embed({
        model: openai.embedding('text-embedding-3-small'),
        value: content,
      });
      if (Array.isArray(embedding) && embedding.length === EMBEDDING_DIM) return embedding;
    } catch (err) {
      console.warn('[RAG] OpenAI embedding failed, falling back to Gemini:', err);
    }
  }

  if (!geminiKey) throw new Error('No embedding provider configured (GEMINI_API_KEY/OPENAI_API_KEY missing)');

  const genAI = new GoogleGenerativeAI(geminiKey);
  const model = genAI.getGenerativeModel({ model: EMBEDDING_MODEL });
  const result = await model.embedContent({
    content: { role: 'user', parts: [{ text: content }] },
    outputDimensionality: EMBEDDING_DIM,
  } as any);
  const values = result?.embedding?.values;
  if (!Array.isArray(values) || values.length !== EMBEDDING_DIM) {
    throw new Error(`Invalid embedding dimension: expected ${EMBEDDING_DIM}, got ${values?.length ?? 0}`);
  }
  return values;
}
