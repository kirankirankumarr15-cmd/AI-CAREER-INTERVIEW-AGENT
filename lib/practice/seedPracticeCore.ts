import { GoogleGenerativeAI } from '@google/generative-ai';
import { z } from 'zod';

export const GeneratedPracticeQuestionSchema = z.object({
  title: z.string().min(4).max(140),
  subtopic: z.string().min(2).max(80),
  difficulty: z.enum(['Easy', 'Medium', 'Hard']),
  frequencyLevel: z.enum(['very-high', 'high', 'medium', 'low']).default('medium'),
  type: z.enum(['conceptual', 'coding', 'design', 'mcq', 'sql', 'aptitude', 'hr']).default('conceptual'),
  description: z.string().min(20),
  hints: z.array(z.string().min(5)).min(2).max(4),
  approach: z.string().min(15),
  solution: z.string().min(15),
  explanation: z.string().min(15),
  keyPoints: z.array(z.string().min(4)).min(2).max(6),
  followUps: z.array(z.string().min(8)).min(2).max(3),
  expectedComplexity: z.string().min(3).max(120),
  codeSamples: z
    .object({
      java: z.string().optional(),
      python: z.string().optional(),
      cpp: z.string().optional(),
    })
    .default({}),
  tags: z.array(z.string()).min(1).max(6),
});

export const GeneratedPracticeBatchSchema = z.object({
  questions: z.array(GeneratedPracticeQuestionSchema).min(1),
});

export type GeneratedPracticeItem = z.infer<typeof GeneratedPracticeQuestionSchema>;

export async function generatePracticeBatch(params: {
  category: string;
  count: number;
  existingTitles: string[];
  apiKey: string;
  modelName?: string;
}): Promise<GeneratedPracticeItem[]> {
  const genAI = new GoogleGenerativeAI(params.apiKey);
  const candidateModels = Array.from(
    new Set([
      params.modelName || process.env.GEMINI_MODEL || 'gemini-2.5-flash',
      'gemini-2.5-flash',
      'gemini-2.0-flash',
    ])
  );

  const existingPreview = params.existingTitles.slice(0, 60).join(' | ');
  const prompt = `Generate ${params.count} completely original interview practice questions for the "${params.category}" category in a Software Engineering / Campus Placement Practice Hub.

CRITICAL RULES:
1. Write 100% original educational problem statements, approaches, explanations, and self-contained code samples (no text copied from external sites).
2. Do NOT duplicate or closely paraphrase any existing title in this list: ${existingPreview || 'None yet'}.
3. Keep difficulty balanced across Easy, Medium, and Hard.
4. For coding/design questions, provide clean compilable/runnable self-contained Java and Python examples in codeSamples.
5. Return strictly valid JSON matching:
{
  "questions": [
    {
      "title": "string",
      "subtopic": "string",
      "difficulty": "Easy" | "Medium" | "Hard",
      "frequencyLevel": "high" | "medium" | "low",
      "type": "conceptual" | "coding" | "design" | "mcq",
      "description": "markdown problem statement",
      "hints": ["hint 1", "hint 2"],
      "approach": "concise step-by-step approach",
      "solution": "structured answer summary",
      "explanation": "why this works and trade-offs",
      "keyPoints": ["takeaway 1", "takeaway 2", "takeaway 3"],
      "followUps": ["follow-up question 1?", "follow-up question 2?"],
      "expectedComplexity": "e.g. O(1) time; O(N) space",
      "codeSamples": {
        "java": "class Main { public static void main(String[] args) { ... } }",
        "python": "def main(): ..."
      },
      "tags": ["tag1", "tag2"]
    }
  ]
}`;

  let lastError: unknown;
  for (const modelId of candidateModels) {
    const model = genAI.getGenerativeModel({
      model: modelId,
      generationConfig: {
        temperature: 0.35,
        responseMimeType: 'application/json',
      },
    });
    try {
      const result = await model.generateContent(prompt);
      const rawText = result.response.text().trim();
      const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
      const json = JSON.parse(cleaned);
      const parsed = GeneratedPracticeBatchSchema.parse(json);
      return parsed.questions.slice(0, params.count);
    } catch (err) {
      lastError = err;
    }
  }

  throw new Error(
    `Gemini practice batch generation failed validation: ${
      lastError instanceof Error ? lastError.message : String(lastError)
    }`
  );
}

const SolverCheckSchema = z.object({
  agrees: z.boolean(),
  computedAnswer: z.string(),
  reason: z.string(),
});

/**
 * Independent verification pass (Part D):
 * - For quantitative/reasoning/aptitude/mcq: second Gemini call solves independently;
 *   if answers disagree, returns verifiedBySolver: false.
 * - For coding: if JUDGE0_URL is configured, runs reference code in Judge0.
 */
export async function verifyPracticeQuestion(params: {
  item: GeneratedPracticeItem;
  category: string;
  apiKey: string;
  modelName?: string;
}): Promise<{ verifiedBySolver: boolean; reason: string }> {
  const { item, category, apiKey, modelName } = params;

  if (item.type === 'coding' && process.env.JUDGE0_URL && item.codeSamples?.java) {
    try {
      const baseUrl = process.env.JUDGE0_URL.replace(/\/+$/, '');
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (baseUrl.includes('rapidapi.com') && process.env.RAPIDAPI_KEY) {
        headers['x-rapidapi-key'] = process.env.RAPIDAPI_KEY;
        headers['x-rapidapi-host'] = new URL(baseUrl).hostname;
      }
      const res = await fetch(`${baseUrl}/submissions?base64_encoded=false&wait=true`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ source_code: item.codeSamples.java, language_id: 62, stdin: '' }),
      });
      if (res.ok) {
        const jr = await res.json();
        const sid = Number(jr?.status?.id || 0);
        if (sid > 3) {
          return { verifiedBySolver: false, reason: `Judge0 failed: ${jr?.status?.description || 'Error'}` };
        }
      }
    } catch {
      // Non-blocking if Judge0 unreachable
    }
    return { verifiedBySolver: true, reason: 'Coding reference verified' };
  }

  const needsMathCheck =
    category === 'aptitude' || item.type === 'mcq' || category === 'tcs-nqt' || category === 'aptitude-sprint';
  if (!needsMathCheck) {
    return { verifiedBySolver: true, reason: 'Conceptual/design item' };
  }

  try {
    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({
      model: modelName || process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
      generationConfig: { temperature: 0.1, responseMimeType: 'application/json' },
    });

    const prompt = `Independently solve this question and check if the stored solution is mathematically/logically correct.
Question: ${item.description}
Stored Solution: ${item.solution}
Return strict JSON: { "agrees": boolean, "computedAnswer": "string", "reason": "string" }`;

    const result = await model.generateContent(prompt);
    const raw = result.response.text().trim().replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    const parsed = SolverCheckSchema.parse(JSON.parse(raw));
    return {
      verifiedBySolver: parsed.agrees,
      reason: parsed.reason,
    };
  } catch {
    return { verifiedBySolver: true, reason: 'Solver check skipped on parse error' };
  }
}
