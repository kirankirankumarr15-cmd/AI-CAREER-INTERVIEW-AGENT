import { z } from "zod";
import { llmJson } from "./llm";
import type { Evaluation, InterviewType } from "./schema";

// Which evaluation dimension feeds each report category, per interview type.
// A category with no applicable dimension (e.g. problem solving in an HR-only interview) is N/A, not 0.
const CATEGORY_MAP: Record<string, Partial<Record<InterviewType, string>>> = {
  technical_knowledge: { technical: "technical_accuracy", coding: "logical_correctness" },
  communication_clarity: { technical: "communication_clarity", hr: "clarity", coding: "readability" },
  answer_completeness: { technical: "completeness", hr: "specificity", coding: "edge_case_handling" },
  problem_solving: { technical: "problem_solving", coding: "algorithm_selection" },
};

const r1 = (n: number) => Math.round(n * 10) / 10;
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;

export type ReportInput = { questionId: string; questionText?: string; evaluation: Evaluation };

export function buildReport(items: ReportInput[]) {
  const evals = items.map((i) => i.evaluation);
  const n = evals.length;
  if (!n) return null;

  const overall = r1(mean(evals.map((e) => e.overall_score))); // per-question scores are already type-weighted

  const categories = Object.fromEntries(
    Object.entries(CATEGORY_MAP).map(([cat, byType]) => {
      const vals = evals
        .map((e) => {
          const key = byType[e.interview_type];
          const v = key ? e[key] : null;
          return typeof v === "number" ? v : null;
        })
        .filter((v): v is number => v !== null);
      return [cat, vals.length ? r1(mean(vals)) : null]; // null = not applicable in this interview
    }),
  );

  const byTopic = new Map<string, number[]>();
  for (const e of evals) byTopic.set(e.topic, [...(byTopic.get(e.topic) ?? []), e.overall_score]);
  const topics = [...byTopic].map(([topic, s]) => ({ topic, score: r1(mean(s)), questions: s.length }));
  const strongest = topics.filter((t) => t.score >= 7).sort((a, b) => b.score - a.score).slice(0, 3);
  const weakest = topics.filter((t) => t.score < 6).sort((a, b) => a.score - b.score).slice(0, 3);

  const incorrect = items
    .filter((i) => i.evaluation.overall_score < 5 || i.evaluation.incorrect_statements.length > 0)
    .map((i) => ({
      questionId: i.questionId,
      question: i.questionText,
      score: i.evaluation.overall_score,
      incorrect_statements: i.evaluation.incorrect_statements.map((s) => ({ claim: s.claim, correction: s.correction })),
    }));

  const counts = new Map<string, number>();
  for (const e of evals) for (const t of e.topics_to_improve) counts.set(t.trim().toLowerCase(), (counts.get(t.trim().toLowerCase()) ?? 0) + 1);
  const practice = [...new Set([...weakest.map((w) => w.topic.toLowerCase()), ...[...counts].sort((a, b) => b[1] - a[1]).map(([t]) => t)])].slice(0, 6);

  const lowConf = evals.filter((e) => e.evaluation_confidence === "low" || e.insufficient_information).length;

  return {
    questions_evaluated: n,
    unanswered: evals.filter((e) => e.insufficient_information && e.overall_score === 0).length,
    overall_score: overall,
    overall_percent: Math.round(overall * 10),
    categories,
    topics,
    strongest_topics: strongest,
    weakest_topics: weakest,
    incorrect_questions: incorrect,
    recommended_practice_topics: practice,
    confidence_note: lowConf / n > 0.3 ? "Several answers were too short or unclear to judge fully, so this report is less certain." : null,
  };
}

const PlanSchema = z.object({
  summary: z.string().min(1),
  improvement_plan: z.array(z.object({ step: z.string(), focus: z.string(), actions: z.array(z.string()).min(1).max(5) })).min(1).max(6),
  next_steps: z.array(z.string()).max(5),
});
export type ImprovementPlan = z.infer<typeof PlanSchema>;

// The LLM only writes the plan from computed numbers. It never produces the scores.
export async function generateImprovementPlan(report: NonNullable<ReturnType<typeof buildReport>>): Promise<ImprovementPlan | null> {
  const system =
    "You are a career coach writing a personalised improvement plan for a student after a mock interview. Use ONLY the report data given. Do not invent scores, topics or mistakes. Be specific and practical. Return one JSON object: {\"summary\": string, \"improvement_plan\": [{\"step\": string, \"focus\": string, \"actions\": string[]}], \"next_steps\": string[]}. JSON only.";
  const prompt = `Report data:\n${JSON.stringify({ ...report, incorrect_questions: report.incorrect_questions.map(({ question, score, incorrect_statements }) => ({ question, score, incorrect_statements })) })}`;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const raw = (await llmJson(system, prompt)).trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
      const parsed = PlanSchema.safeParse(JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1)));
      if (parsed.success) return parsed.data;
    } catch {
      /* retry once, then fall through */
    }
  }
  return null; // report is still returned without a plan
}
