# PRISM – Dynamic Career Domain Roadmap QA Report

## Confirmed Root Cause
1. `app/api/roadmap/route.ts` previously hardcoded `targetRole: 'Full Stack Developer'` and ignored the selected role (`?role=...`).
2. `lib/roadmap/dynamic-roadmap.ts` keyed `localRoadmapsStore` and SQLite `dynamic_roadmaps` by `userId` alone, overwriting or returning a single `Full Stack Developer` plan regardless of the selected Target Role.
3. `app/(dashboard)/roadmap/page.tsx` fetched `/api/roadmap` only once on mount without watching `profile?.targetRole`, causing a stale `Full Stack Developer` roadmap and a mismatch banner instead of automatically synchronizing.

---

## Supported Career Domains
All roles in `TopBar.tsx` (`SUPPORTED_CAREER_DOMAINS`) and additional aliases in `canonicalizeRoleId` (`lib/roadmap/domainBlueprints.ts`) now have dedicated 12-week blueprints and isolated storage:
- **Cybersecurity Analyst** (`cybersecurity-analyst`)
- **Full Stack Developer** (`full-stack-developer`)
- **Software Developer** (`software-developer`)
- **Frontend Developer** (`frontend-developer`)
- **Backend Developer** (`backend-developer`)
- **Data Analyst** (`data-analyst`)
- **AI/ML Engineer** (`ai-ml-engineer`)
- **Cloud/DevOps** (`cloud-devops`)

---

## Role-Specific Generation, Progress Isolation & Race Prevention
- **Per-Domain Storage:** `dynamic_roadmaps_by_role (user_id, role_id, plan_json, updated_at)` in SQLite + `localRoadmapsStore` keyed by `${userId}::${canonicalizeRoleId(role)}`. Switching domains preserves completed tasks independently for each role.
- **Race-Condition Prevention:** `app/(dashboard)/roadmap/page.tsx` watches `profile?.targetRole`, displays `"Preparing your <Role> roadmap..."` while loading, and uses `AbortController` + `requestSeqRef` to cancel/discard stale responses during rapid role switching.
- **Database Migration:** Created `careerpilot-ai/supabase/migrations/20261229000200_roadmap_per_role.sql` (idempotent `role_id`, `version`, `last_accessed_at` columns + `(user_id, role_id)` index on `public.roadmaps`). Not executed against remote Supabase from this offline environment.

---

## Files Created / Modified
- `careerpilot-ai/lib/roadmap/domainBlueprints.ts` (created: `canonicalizeRoleId`, 12-week domain blueprints)
- `careerpilot-ai/supabase/migrations/20261229000200_roadmap_per_role.sql` (created)
- `careerpilot-ai/lib/roadmap/dynamic-roadmap.ts` (modified: per-domain storage, blueprint-driven 12-week generation, task lookup across all user domains)
- `careerpilot-ai/app/api/roadmap/route.ts` (modified: reads `?role=` and returns/generates role-specific plan)
- `careerpilot-ai/app/api/roadmap/replan/route.ts` (modified: replans active `targetRole` without resetting to Full Stack Developer)
- `careerpilot-ai/app/(dashboard)/roadmap/page.tsx` (modified: auto-syncs on `profile?.targetRole` change with `AbortController` and loading state)
- `careerpilot-ai/tests/roadmap-activity.test.ts` & `careerpilot-ai/tests/e2e/roadmap-domains.spec.ts` (updated / created)

---

## Verification Results
- **TypeScript (`node ./node_modules/typescript/bin/tsc --noEmit`):** PASS (exit code `0`)
- **Vitest (`tests/roadmap-activity.test.ts`, `tests/dsa-bank.test.ts`, `tests/interview-intent.test.ts`, `tests/ssrf-guard.test.ts`):** PASS (`4` test files, `11` tests passed)
- **Production Build (`npm run build`):** PASS (`89/89` routes compiled)
- **Playwright E2E (`tests/e2e/roadmap-domains.spec.ts`):** PASS (`1` passed in `5.1s` against `next start` on port `3024`, verifying `Cybersecurity Analyst`, `Data Analyst`, and rapid switching `AI/ML Engineer` → `Cloud/DevOps`)

---

## Evidence (Screenshots)
- `C:/Users/kiran/.gemini/antigravity/brain/96b945bd-54de-45b6-9e0e-d6a288224d04/domain-cybersecurity.png`
- `C:/Users/kiran/.gemini/antigravity/brain/96b945bd-54de-45b6-9e0e-d6a288224d04/domain-data-analyst.png`
- `C:/Users/kiran/.gemini/antigravity/brain/96b945bd-54de-45b6-9e0e-d6a288224d04/domain-cloud-devops.png`
