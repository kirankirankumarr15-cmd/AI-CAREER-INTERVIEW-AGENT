# PRISM – Roadmap Agent Final QA & Audit Report

## Executive Summary
The Learning Roadmap / Roadmap Agent **Launch Activity** workflow, activity-to-route mapping across Weeks 1–12, contextual **Roadmap Task Banner**, SQLite persistence, idempotent completion tracking, `<50%` revision generation, and open-redirect sanitization have been implemented and verified.

**Deployment Readiness:** **READY AFTER MANUAL MIGRATION** (SQLite persistence and Playwright E2E pass locally; Supabase SQL migration `supabase/migrations/20261229000100_roadmap_task_tracking.sql` must be executed in the Supabase SQL Editor for cloud Postgres persistence).

---

## Original Root Cause
1. `app/(dashboard)/roadmap/page.tsx` rendered `Launch Activity →` as a static `<Link href={task.resources[0].url}>` without updating `in_progress` / `startedAt`, passing `roadmapTaskId`, `week`, `topic`, `difficulty`, or `returnTo`, or handling missing URLs.
2. `lib/roadmap/dynamic-roadmap.ts` hardcoded `url: '/practice'` across Weeks 3–12 and `url: '/practice/technical'` for Week 2 DBMS instead of routing to specific PRISM modules.
3. Destination pages lacked a contextual `RoadmapTaskBanner` and automatic completion hooks on practice submission.

---

## Activity Mapping Report
| Category / Week Focus | Route | Parameters Passed | Verified |
|---|---|---|---|
| DSA / Daily Practice Drill | `/practice/dsa` | `roadmapTaskId`, `week`, `taskTitle`, `topic` (`Graphs`, `Trees`, `Dynamic Programming`, `Stacks & Queues`, `Arrays`), `difficulty`, `duration`, `returnTo=/roadmap` | Unit + Playwright E2E |
| Operating Systems (W4) | `/practice/os` | Same | Unit |
| Computer Networks (W5) | `/practice/cn` | Same | Unit |
| DBMS & SQL (W2) | `/practice/dbms` | Same | Unit |
| Group Discussion (W7) | `/interview/gd` | Same | Unit + Playwright E2E |
| System Design / OOP (W9) | `/practice/oop` | Same | Unit |
| TCS NQT / Placement Mock (W11) | `/practice/packs/tcs-nqt` | Same | Unit |
| Mock Interview (W12) | `/interview/room` | Same | Unit |
| Aptitude | `/practice/aptitude` | Same | Unit |
| Resume / ATS | `/resume`, `/resume/ats` | Same | Unit |
| Communication | `/practice/communication` | Same | Unit |
| Programming | `/practice/java` | Same | Unit |
| Project / Reading | `/learn` | Same | Unit |

---

## Database Migration Report
- **Migration file:** `careerpilot-ai/supabase/migrations/20261229000100_roadmap_task_tracking.sql`
- **Active local engine:** SQLite (`dynamic_roadmaps` table in `getSqliteDb()`, `lib/roadmap/dynamic-roadmap.ts`)
- **Cloud engine:** Supabase Postgres (`public.roadmap_tasks` — migration created, **not executed** against remote Supabase from this offline sandbox)
- **Columns & RLS:** `status`, `topic`, `subtopic`, `difficulty`, `activity_type`, `activity_params`, `started_at`, `completed_at`, `result_score`, `attempt_id`, `skip_reason`, `sort_order`; RLS policies enforce `user_id = auth.uid()` for `select`, `insert`, and `update`.

---

## Security & Completion Tracking
- **Ownership Isolation:** Verified in `tests/roadmap-activity.test.ts` (User B cannot `start`, `complete`, or `skip` User A's tasks).
- **Open Redirect Protection:** `RoadmapTaskBanner.tsx` rejects external `returnTo` values and only permits relative paths (`startsWith('/') && !startsWith('//')`).
- **Idempotency & Revision Policy:** Duplicate `completeRoadmapTask` calls return `alreadyCompleted: true` without inflating `weekProgress`. Scores `< 50` add one non-duplicating `revision` task excluded from the non-revision denominator.
- **Auto-Completion Hook:** `app/(dashboard)/practice/solve/[id]/page.tsx` forwards active `roadmapTaskId` to `POST /api/practice/arena/submit`, which calls `completeRoadmapTask`.

---

## Test Execution Summary
- **TypeScript (`tsc --noEmit`):** PASS (exit code `0`)
- **Production Build (`npm run build`):** PASS (`89/89` routes compiled)
- **Vitest (`roadmap-activity.test.ts`, `dsa-bank.test.ts`, `interview-intent.test.ts`, `ssrf-guard.test.ts`):** PASS (`4` files, `10` tests passed)
- **Playwright E2E (`tests/e2e/roadmap-agent.spec.ts`):** PASS (`1` passed in `39.5s` against `next dev` on port `3022`)

---

## Files Created / Modified
- `careerpilot-ai/lib/roadmap/activityRouter.ts` (created)
- `careerpilot-ai/components/roadmap/RoadmapTaskBanner.tsx` (created)
- `careerpilot-ai/supabase/migrations/20261229000100_roadmap_task_tracking.sql` (created)
- `careerpilot-ai/types/index.ts` (modified)
- `careerpilot-ai/lib/roadmap/dynamic-roadmap.ts` (modified: SQLite persistence, Weeks 2–12 routes, lifecycle & revision logic)
- `careerpilot-ai/app/api/roadmap/task/route.ts` (modified: Zod-validated `start`/`complete`/`skip`/`toggle`)
- `careerpilot-ai/app/(dashboard)/roadmap/page.tsx` (modified: `handleLaunchActivity`, loading/error/Retry states, role mismatch notice)
- `careerpilot-ai/app/(dashboard)/layout.tsx` (modified: mounted `<RoadmapTaskBanner />`)
- `careerpilot-ai/components/practice/ProblemList.tsx` (modified: auto-applies `?topic=` query parameter)
- `careerpilot-ai/app/api/practice/arena/submit/route.ts` & `careerpilot-ai/app/(dashboard)/practice/solve/[id]/page.tsx` (modified: auto-completion hook)
- `careerpilot-ai/tests/roadmap-activity.test.ts` & `careerpilot-ai/tests/e2e/roadmap-agent.spec.ts` (created)

---

## Evidence (Screenshots)
- `C:/Users/kiran/.gemini/antigravity/brain/96b945bd-54de-45b6-9e0e-d6a288224d04/roadmap-initial.png`
- `C:/Users/kiran/.gemini/antigravity/brain/96b945bd-54de-45b6-9e0e-d6a288224d04/roadmap-w8-graphs.png`
- `C:/Users/kiran/.gemini/antigravity/brain/96b945bd-54de-45b6-9e0e-d6a288224d04/roadmap-w8-completed.png`
- `C:/Users/kiran/.gemini/antigravity/brain/96b945bd-54de-45b6-9e0e-d6a288224d04/roadmap-w7-gd.png`
