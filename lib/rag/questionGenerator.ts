import 'server-only';
import { z } from 'zod';
import { generateText } from '@/lib/ai/gemini';

export const GeneratedQuestionSchema = z.object({
  topic: z.string().min(2),
  subtopic: z.string().optional().default('Core Concepts'),
  question: z.string().min(12),
  correctAnswer: z.string().min(15),
  detailedExplanation: z.string().min(15),
  beginnerExplanation: z.string().min(10),
  realWorldExample: z.string().optional().default(''),
  difficultyLevel: z.enum(['Beginner', 'Intermediate', 'Advanced']),
  expectedInterviewLevel: z.string().optional().default('Fresher / Campus Placement'),
  questionType: z.enum([
    'basic',
    'intermediate',
    'advanced',
    'conceptual',
    'coding',
    'scenario',
    'follow_up',
    'hr',
    'resume',
  ]),
  relatedConcepts: z.array(z.string()).default([]),
  keywords: z.array(z.string()).default([]),
  programmingLanguage: z.string().optional().nullable(),
  jobRole: z.string().optional().nullable(),
  company: z.string().optional().nullable(),
  codingDetails: z
    .object({
      problemStatement: z.string(),
      inputOutput: z.string(),
      constraints: z.string(),
      testCases: z.array(z.object({ input: z.string(), output: z.string() })).default([]),
      expectedSolution: z.string(),
      timeComplexity: z.string(),
      spaceComplexity: z.string(),
      commonMistakes: z.array(z.string()).default([]),
    })
    .optional()
    .nullable(),
});

export type ValidatedGeneratedQuestion = z.infer<typeof GeneratedQuestionSchema>;

export async function generateQuestionsFromKnowledge(params: {
  topic: string;
  sourceText: string;
  sourceName: string;
  sourceUrl?: string;
  license?: string;
  jobRole?: string;
  company?: string;
  count?: number;
  includeCoding?: boolean;
}): Promise<{
  questions: Array<
    ValidatedGeneratedQuestion & {
      originalSource: string;
      sourceUrl?: string;
      licenseMetadata: string;
      isAiGenerated: true;
      validationStatus: 'validated';
    }
  >;
  rejectedCount: number;
}> {
  const count = Math.max(1, Math.min(params.count ?? 4, 8));
  const excerpt = (params.sourceText || '').slice(0, 4500);

  const prompt = `
You are an expert technical curriculum and interview question author for PRISM Placement Intelligence.
Based ONLY on the permitted educational source excerpt below, generate ${count} original, accurate interview questions for the topic "${params.topic}"${params.jobRole ? ` targeting the "${params.jobRole}" role` : ''}${params.company ? ` (aligned with public ${params.company} hiring competencies — do NOT claim these are leaked company questions)` : ''}.

PERMITTED SOURCE EXCERPT (${params.sourceName}):
"""
${excerpt}
"""

REQUIREMENTS:
- Include a mix of basic, intermediate, advanced, conceptual, scenario, and${params.includeCoding ? ' at least 1 practical coding' : ' follow-up'} questions.
- Every question must have a clear, technically accurate correctAnswer, detailedExplanation, beginnerExplanation, and realWorldExample.
- For any coding question (questionType = "coding"), populate "codingDetails" with problemStatement, inputOutput, constraints, testCases, expectedSolution, timeComplexity, spaceComplexity, and commonMistakes.
- Return ONLY a valid JSON array of objects matching this schema:
[
  {
    "topic": "${params.topic}",
    "subtopic": "...",
    "question": "...",
    "correctAnswer": "...",
    "detailedExplanation": "...",
    "beginnerExplanation": "...",
    "realWorldExample": "...",
    "difficultyLevel": "Beginner" | "Intermediate" | "Advanced",
    "expectedInterviewLevel": "Fresher / Campus Placement",
    "questionType": "conceptual" | "coding" | "scenario" | "follow_up" | "hr" | "basic" | "intermediate" | "advanced",
    "relatedConcepts": ["..."],
    "keywords": ["..."],
    "programmingLanguage": null,
    "jobRole": ${params.jobRole ? JSON.stringify(params.jobRole) : 'null'},
    "company": ${params.company ? JSON.stringify(params.company) : 'null'},
    "codingDetails": null
  }
]
`;

  let raw = '';
  try {
    raw = await generateText(prompt, {
      system: 'Return ONLY valid JSON array. No markdown fences or commentary.',
      temperature: 0.4,
      maxOutputTokens: 2500,
      timeoutMs: 20000,
    });
  } catch (err) {
    console.warn('[QuestionGenerator] Gemini generation failed:', err);
    return { questions: [], rejectedCount: 0 };
  }

  const clean = raw.replace(/```json/gi, '').replace(/```/g, '').trim();
  let parsedArray: unknown[] = [];
  try {
    const parsed = JSON.parse(clean);
    parsedArray = Array.isArray(parsed) ? parsed : [parsed];
  } catch {
    return { questions: [], rejectedCount: 1 };
  }

  const valid: Array<
    ValidatedGeneratedQuestion & {
      originalSource: string;
      sourceUrl?: string;
      licenseMetadata: string;
      isAiGenerated: true;
      validationStatus: 'validated';
    }
  > = [];
  let rejectedCount = 0;

  for (const item of parsedArray) {
    const check = GeneratedQuestionSchema.safeParse(item);
    if (!check.success) {
      rejectedCount += 1;
      continue;
    }
    if (check.data.questionType === 'coding' && !check.data.codingDetails) {
      rejectedCount += 1;
      continue;
    }
    valid.push({
      ...check.data,
      originalSource: params.sourceName,
      sourceUrl: params.sourceUrl,
      licenseMetadata: params.license || 'Public Educational Source (AI-Generated Practice)',
      isAiGenerated: true,
      validationStatus: 'validated',
    });
  }

  return { questions: valid, rejectedCount };
}
