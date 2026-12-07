# PRISM Phase 3: Answer Evaluation Engine

**Status: integrated into project.** Verify with `scripts/test-evaluation.ts` against your real Gemini key and ensure your Supabase schema matches `lib/evaluation/config.ts`.

## Assumptions (check these first)
- Next.js App Router + Supabase, with `@/utils/supabase/server` exporting `createClient()` and `@/lib/ai/gemini` exporting `generateText(prompt, { system, temperature, maxOutputTokens })`.
  If your Gemini helper differs, change only `lib/evaluation/llm.ts`.
- Table and column names are guesses. Edit `lib/evaluation/config.ts` to match your schema. Nothing else needs renaming.
- Env vars: `GEMINI_API_KEY`, `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (server only, never `NEXT_PUBLIC_`).
- Install: `npm i zod @supabase/supabase-js` and `npm i -D tsx` (if not already present).

## Files
| File | Purpose |
|---|---|
| `lib/evaluation/config.ts` | Maps the engine to your existing tables/columns |
| `lib/evaluation/schema.ts` | Zod schemas per interview type, weights, gates |
| `lib/evaluation/evaluate.ts` | Prompt building, Gemini call, validation, quote check, scoring |
| `lib/evaluation/report.ts` | Final report aggregation and improvement plan |
| `lib/evaluation/llm.ts`, `admin.ts` | Adapter to your Gemini helper; service-role client |
| `app/api/interview/evaluate/route.ts` | `POST` evaluate one answer and store it |
| `app/api/interview/report/route.ts` | `POST` build the final report |
| `components/EvaluationCard.tsx` | Animated score ring, dimension bars, feedback sections |
| `supabase/migrations/20261125_evaluation_columns.sql` | Adds columns to your existing answers table, plus a tamper-protection trigger |
| `scripts/test-evaluation.ts` | Live test with 14 cases |

## Database changes
Only `ALTER TABLE ... ADD COLUMN` on your existing answers table: `evaluation` (jsonb), `evaluation_score`, `topics_to_improve`, `evaluation_version`, `evaluated_at`.
No new tables. A trigger stops students from writing those columns from the browser; only the server (service role) can.
Your existing RLS policies apply to the new columns. Check them with the query in the SQL file.

## How scoring works
- Gemini rates each dimension 0-10 for the interview type (technical, HR, coding use different rubrics) at temperature 0.
- The overall score is computed in code, not by the model: a weighted mean of the applicable dimensions (null/not-applicable dimensions are skipped, not counted as 0).
  A failed core dimension caps the overall (technical accuracy < 3.5 caps at 4, etc.), so a well-written wrong answer cannot score well.
- Every strength and every "incorrect statement" must quote the student's answer. Quotes that are not really in the answer are dropped and confidence is lowered.
- Empty answers return 0 without calling Gemini. Prompt-injection text in an answer is treated as data.
- Coding: no sandbox runner is included. Code is reviewed statically and the result says `executed: false`.

## Connect to your interview UI
After the student submits an answer, call:
```ts
const res = await fetch("/api/interview/evaluate", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ sessionId, questionId, answer }),
});
const data = await res.json(); // { stored: true, evaluation? }
```
`evaluation` is returned only when the session's feedback mode equals `DB.immediateValue`. Otherwise it is stored silently.
Render it with `<EvaluationCard evaluation={data.evaluation} />`. At the end, `POST /api/interview/report` with `{ sessionId }` returns `{ report, plan }`.
