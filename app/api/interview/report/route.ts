import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/utils/supabase/server";
import { DB } from "@/lib/evaluation/config";
import { buildReport, generateImprovementPlan } from "@/lib/evaluation/report";
import type { Evaluation } from "@/lib/evaluation/schema";
import { GeminiError } from "@/lib/ai/gemini";

export const runtime = "nodejs";
export const maxDuration = 60;

const Body = z.object({ sessionId: z.string().min(1) });

export async function POST(req: Request) {
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  const { sessionId } = body.data;

  try {
    const supabase = await createClient();
    const { data: auth } = await supabase.auth.getUser();
    if (!auth?.user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

    const { data: session } = await supabase.from(DB.sessions).select("*").eq("id", sessionId).maybeSingle();
    if (!session) return NextResponse.json({ error: "Session not found" }, { status: 404 });
    if (session[DB.s.userId] && session[DB.s.userId] !== auth.user.id) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    // The report is only available once the interview is finished (or the mode shows feedback live).
    const finished = session[DB.s.status] === DB.completedValue || session[DB.s.feedbackMode] === DB.immediateValue;
    if (!finished) return NextResponse.json({ error: "Finish the interview to see your report" }, { status: 409 });

    const [{ data: answers }, { data: questions }] = await Promise.all([
      supabase.from(DB.answers).select("*").eq(DB.a.sessionId, sessionId).not("evaluation", "is", null),
      supabase.from(DB.questions).select("*").eq(DB.q.sessionId, sessionId),
    ]);

    const qText = new Map((questions ?? []).map((q: any) => [String(q.id), String(q[DB.q.text])]));
    const report = buildReport(
      (answers ?? []).map((a: any) => ({
        questionId: String(a[DB.a.questionId]),
        questionText: qText.get(String(a[DB.a.questionId])),
        evaluation: a.evaluation as Evaluation,
      })),
    );
    if (!report) return NextResponse.json({ error: "No evaluated answers yet" }, { status: 404 });

    const plan = await generateImprovementPlan(report);
    return NextResponse.json({ report, plan });
  } catch (e) {
    if (e instanceof GeminiError) return NextResponse.json({ error: e.message, code: e.code }, { status: e.status });
    console.error("[report]", e);
    return NextResponse.json({ error: "Could not build report" }, { status: 500 });
  }
}
