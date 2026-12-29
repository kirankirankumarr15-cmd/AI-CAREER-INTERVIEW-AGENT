import { test, expect } from '@playwright/test';

const BASE_URL = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3025';
const SCREENSHOT_DIR =
  process.env.PLAYWRIGHT_SCREENSHOT_DIR ||
  'C:/Users/kiran/.gemini/antigravity/brain/96b945bd-54de-45b6-9e0e-d6a288224d04';

test('Roadmap Agent: Launching activity without submission retains In Progress (no false completion)', async ({
  page,
  context,
}) => {
  test.setTimeout(90_000);

  await context.addCookies([
    { name: 'careerpilot_session', value: 'active', url: BASE_URL },
    { name: 'careerpilot_user_id', value: '00000000-0000-4000-8000-000000000099', url: BASE_URL },
  ]);

  const consoleErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });

  await page.goto(`${BASE_URL}/roadmap`, { waitUntil: 'networkidle' });
  await expect(page.getByText('Personalized Placement Roadmap')).toBeVisible({ timeout: 15000 });
  await page.screenshot({ path: `${SCREENSHOT_DIR}/roadmap-not-started.png`, fullPage: false });

  // Verify Today's Assigned Missions shows 0 / 2 Completed (or 0 / 3 Completed) and clicking a mission card launches the activity instead of marking it complete
  const initialMissionCounter = await page.locator('text=/0 \\/ \\d+ Completed/').first().textContent();
  expect(initialMissionCounter).toContain('0 /');

  const firstMissionCard = page.locator('div[role="button"]').first();
  await firstMissionCard.click();
  await page.waitForURL(/\/(practice|interview|resume|learn|profile)/, { timeout: 15000 });

  // Return to Roadmap without submitting -> mission counter MUST still be 0 / N Completed!
  await page.getByRole('link', { name: /Back to Roadmap/i }).click();
  await page.waitForURL(/\/roadmap/, { timeout: 15000 });
  await expect(page.locator('text=/0 \\/ \\d+ Completed/').first()).toBeVisible({ timeout: 10000 });

  // Verify direct toggle API call is rejected with 403 for auto-evaluated tasks
  const toggleRes = await page.evaluate(async () => {
    const rm = await fetch('/api/roadmap').then((r) => r.json());
    const tid = rm.dynamicPlan?.weeks?.[0]?.tasks?.[0]?.id;
    const res = await fetch('/api/roadmap/task', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ taskId: tid, action: 'toggle' }),
    });
    return res.status;
  });
  expect(toggleRes).toBe(403);

  // Expand Week 8: Graph Theory Foundations
  const w8Header = page.getByText('Graph Theory Foundations');
  await w8Header.scrollIntoViewIfNeeded();
  await w8Header.click();

  const w8Launch = page.getByRole('button', {
    name: /Milestone Core Task: Graph Algorithms: BFS, DFS & Shortest Path/i,
  });
  await expect(w8Launch).toBeVisible();
  await w8Launch.click();

  await page.waitForURL(/\/practice\/dsa\?.*roadmapTaskId=/, { timeout: 15000 });
  await expect(page.getByText(/Topic:\s*Graphs/)).toBeVisible({ timeout: 15000 });

  // Auto-evaluated DSA task must NOT show a manual Mark as Done bypass button
  await expect(page.getByText(/Verified upon submission/i)).toBeVisible();
  await expect(page.getByRole('button', { name: /Mark as Done/i })).toHaveCount(0);

  // Return to Roadmap without submitting -> task must remain In Progress (0/2 Tasks)
  await page.getByRole('link', { name: /Back to Roadmap/i }).click();
  await page.waitForURL(/\/roadmap/, { timeout: 15000 });
  await expect(page.getByText('Personalized Placement Roadmap')).toBeVisible({ timeout: 15000 });
  await page.reload({ waitUntil: 'networkidle' });

  const w8After = page.getByText('Graph Theory Foundations');
  await w8After.scrollIntoViewIfNeeded();
  await w8After.click();
  await expect(
    page.getByRole('button', {
      name: /Continue Activity for Milestone Core Task: Graph Algorithms: BFS, DFS & Shortest Path/i,
    })
  ).toBeVisible({ timeout: 10000 });
  await page.screenshot({ path: `${SCREENSHOT_DIR}/roadmap-in-progress.png`, fullPage: false });

  expect(
    consoleErrors.filter(
      (e) => !e.includes('favicon') && !e.includes('ERR_NAME_NOT_RESOLVED') && !e.includes('403 (Forbidden)')
    )
  ).toEqual([]);
});
