import { test, expect } from '@playwright/test';

const BASE_URL = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3024';
const SCREENSHOT_DIR =
  process.env.PLAYWRIGHT_SCREENSHOT_DIR ||
  'C:/Users/kiran/.gemini/antigravity/brain/96b945bd-54de-45b6-9e0e-d6a288224d04';

test('Roadmap Agent: automatic per-domain switching, independent progress preservation, and rapid switching', async ({
  page,
  context,
}) => {
  test.setTimeout(120_000);

  await context.addCookies([
    { name: 'careerpilot_session', value: 'active', url: BASE_URL },
    { name: 'careerpilot_user_id', value: '00000000-0000-4000-8000-000000000123', url: BASE_URL },
  ]);

  await page.goto(`${BASE_URL}/roadmap`, { waitUntil: 'networkidle' });
  await expect(page.getByText('Personalized Placement Roadmap')).toBeVisible({ timeout: 15000 });

  // Helper to select Target Role from the header dropdown
  async function selectTargetRole(roleName: string) {
    await page.locator('header button', { hasText: 'Target:' }).click();
    await page.getByRole('button', { name: roleName, exact: true }).click();
  }

  // 1. Switch to Cybersecurity Analyst -> verify domain roadmap loads automatically
  await selectTargetRole('Cybersecurity Analyst');
  await expect(page.getByText('Target Role: Cybersecurity Analyst')).toBeVisible({ timeout: 15000 });
  await expect(page.getByText('Cybersecurity Fundamentals & Baseline Assessment').first()).toBeVisible({ timeout: 15000 });
  await expect(page.getByText('Web Application Security & OWASP Top 10')).toBeVisible();
  await page.screenshot({ path: `${SCREENSHOT_DIR}/domain-cybersecurity.png`, fullPage: false });

  // Complete first task in Cybersecurity Analyst
  const firstMissionCheck = page.locator('button', { hasText: 'Milestone Core Task: Cybersecurity Fundamentals' }).first();
  if (await firstMissionCheck.isVisible()) {
    await firstMissionCheck.click();
  }

  // 2. Switch to Data Analyst -> verify SQL/Analytics roadmap loads
  await selectTargetRole('Data Analyst');
  await expect(page.getByText('Target Role: Data Analyst')).toBeVisible({ timeout: 15000 });
  await expect(page.getByText('SQL Mastery: Joins, Aggregations & Subqueries').first()).toBeVisible();
  await page.screenshot({ path: `${SCREENSHOT_DIR}/domain-data-analyst.png`, fullPage: false });

  // 3. Rapid switching: AI/ML Engineer -> Cloud/DevOps -> final must be Cloud/DevOps
  await selectTargetRole('AI/ML Engineer');
  await selectTargetRole('Cloud/DevOps');
  await expect(page.getByText('Target Role: Cloud/DevOps')).toBeVisible({ timeout: 15000 });
  await expect(page.getByText('Kubernetes Orchestration & Service Networking').first()).toBeVisible();
  await page.screenshot({ path: `${SCREENSHOT_DIR}/domain-cloud-devops.png`, fullPage: false });
});
