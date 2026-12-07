import { z } from "zod";

export const INTERVIEW_TYPES = ["technical", "hr", "coding"] as const;
export type InterviewType = (typeof INTERVIEW_TYPES)[number];

const score = z.number().min(0).max(10);
const nScore = score.nullable(); // null = dimension not applicable to this question

const common = {
  topic: z.string().min(1),
  strengths: z.array(z.object({ point: z.string().min(1), quote: z.string().min(1) })).max(6),
  weaknesses: z.array(z.string()).max(6),
  missing_concepts: z.array(z.string()).max(8),
  incorrect_statements: z
    .array(z.object({ claim: z.string().min(1), quote: z.string().min(1), correction: z.string().min(1) }))
    .max(6),
  improvement_suggestions: z.array(z.string()).max(6),
  topics_to_improve: z.array(z.string()).max(6),
  feedback: z.string().min(1),
  stronger_answer_example: z.string().nullable(),
  evaluation_confidence: z.enum(["low", "medium", "high"]),
  insufficient_information: z.boolean(),
};

export const SCHEMAS = {
  technical: z.object({
    ...common,
    technical_accuracy: score,
    conceptual_understanding: score,
    completeness: score,
    relevance: score,
    problem_solving: nScore,
    use_of_examples: score,
    communication_clarity: score,
  }),
  hr: z.object({
    ...common,
    relevance: score,
    clarity: score,
    structure: score,
    specificity: score,
    professionalism: score,
    example_quality: nScore,
  }),
  coding: z.object({
    ...common,
    logical_correctness: score,
    algorithm_selection: score,
    time_complexity: score,
    space_complexity: score,
    edge_case_handling: score,
    readability: score,
    time_complexity_analysis: z.string(),
    space_complexity_analysis: z.string(),
  }),
} as const;

// Dimension weights per interview type (a design choice, documented in the README).
// Weight 0 = reported to the student and used in the final report, but not part of the question's overall score.
export const WEIGHTS: Record<InterviewType, Record<string, number>> = {
  technical: { technical_accuracy: 0.3, conceptual_understanding: 0.2, completeness: 0.2, relevance: 0.1, problem_solving: 0.1, use_of_examples: 0.1, communication_clarity: 0 },
  hr: { relevance: 0.2, clarity: 0.2, structure: 0.15, specificity: 0.25, professionalism: 0.1, example_quality: 0.1 },
  coding: { logical_correctness: 0.35, algorithm_selection: 0.15, time_complexity: 0.1, space_complexity: 0.1, edge_case_handling: 0.15, readability: 0.15 },
};

// An answer that fails its core dimension cannot score well just because it is well written.
export const GATES: Record<InterviewType, { dim: string; below: number; cap: number }> = {
  technical: { dim: "technical_accuracy", below: 3.5, cap: 4 },
  hr: { dim: "relevance", below: 2.5, cap: 3 },
  coding: { dim: "logical_correctness", below: 3.5, cap: 4 },
};

export type CommonFields = z.infer<z.ZodObject<typeof common>>;
export type Evaluation = CommonFields & {
  interview_type: InterviewType;
  overall_score: number;
  rubric_version: string;
  unverified_claims_removed: number;
  execution?: { executed: boolean; note?: string; passed?: number; total?: number };
  [dimension: string]: unknown;
};
