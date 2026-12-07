import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/utils/supabase/server"; // existing server-side Supabase helper
import { adminClient } from "@/lib/evaluation/admin";
import { DB } from "@/lib/evaluation/config";
import { evaluateAnswer, EvaluationError, RUBRIC_VERSION } from "@/lib/evaluation/evaluate";
import { INTERVIEW_TYPES, type InterviewType } from "@/lib/evaluation/schema";
import { GeminiError } from "@/lib/ai/gemini";

export const runtime = "nodejs";
export const maxDuration = 60;

const Body = z.object({
  sessionId: z.string().min(1),
  questionId: z.string().min(1),
  answer: z.string().max(8000),
  language: z.string().max(30).optional(),
});

function httpError(e: unknown) {
  if (e instanceof GeminiError) return NextResponse.json({ error: e.message, code: e.code }, { status: e.status });
  if (e instanceof EvaluationError) return NextResponse.json({ error: e.message, code: e.code }, { status: e.code === "BAD_INPUT" ? 400 : 502 });
  console.error("[evaluate]", e);
  return NextResponse.json({ error: "Evaluation failed" }, { status: 500 });
}

export async function POST(req: Request) {
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  const { sessionId, questionId, answer, language } = body.data;

  try {
    const supabase = await createClient(); // user-scoped: existing RLS decides what this user can read
    const { data: auth } = await supabase.auth.getUser();
    const user = auth?.user;
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

    const { data: session } = await supabase.from(DB.sessions).select("*").eq("id", sessionId).maybeSingle();
    if (!session) return NextResponse.json({ error: "Session not found" }, { status: 404 });
    if (session[DB.s.userId] && session[DB.s.userId] !== user.id) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    const { data: q } = await supabase.from(DB.questions).select("*").eq("id", questionId).eq(DB.q.sessionId, sessionId).maybeSingle();
    if (!q) return NextResponse.json({ error: "Question not found" }, { status: 404 });

    // The question text always comes from the DB, never from the client.
    const rawType = String(session[DB.s.type] ?? "technical").toLowerCase();
    const interviewType = ((INTERVIEW_TYPES as readonly string[]).includes(rawType) ? rawType : "technical") as InterviewType;

    const evaluation = await evaluateAnswer({
      interviewType,
      role: String(session[DB.s.role] ?? "Software Engineer"),
      difficulty: String(session[DB.s.difficulty] ?? "intermediate"),
      question: String(q[DB.q.text]),
      answer,
      referenceNotes: q[DB.q.referenceNotes] ?? null,
      language,
    });

    // Only the server (service role) can write evaluation columns; a DB trigger blocks client tampering.
    const admin = adminClient();
    const row = {
      [DB.a.text]: answer,
      evaluation,
      evaluation_score: evaluation.overall_score,
      topics_to_improve: evaluation.topics_to_improve,
      evaluation_version: RUBRIC_VERSION,
      evaluated_at: new Date().toISOString(),
    };
    const upd = await admin.from(DB.answers).update(row).eq(DB.a.sessionId, sessionId).eq(DB.a.questionId, questionId).select("id");
    if (upd.error) throw upd.error;
    if (!upd.data?.length) {
      const ins = await admin.from(DB.answers).insert({ ...row, [DB.a.sessionId]: sessionId, [DB.a.questionId]: questionId, [DB.a.userId]: user.id });
      if (ins.error) throw ins.error;
    }

    // Respect the interview mode: feedback is only returned during the interview if the mode allows it.
    const reveal = session[DB.s.feedbackMode] === DB.immediateValue;
    return NextResponse.json(reveal ? { stored: true, evaluation } : { stored: true });
  } catch (e) {
    return httpError(e);
  }
}
