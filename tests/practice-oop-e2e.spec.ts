import { test, expect } from '@playwright/test';

const BASE_URL = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3022';
const SCREENSHOT_DIR =
  process.env.PLAYWRIGHT_SCREENSHOT_DIR ||
  'C:/Users/kiran/.gemini/antigravity/brain/96b945bd-54de-45b6-9e0e-d6a288224d04';

test.describe('Practice Arena OOP & System Design E2E', () => {
  test('renders 36 OOP questions, filters, Overview resources, 14-day Study Plan persistence, Solve view & Submissions', async ({
    page,
    context,
  }) => {
    const pageErrors: string[] = [];
    const serverErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('response', (res) => {
      if (res.url().startsWith(BASE_URL) && res.status() >= 500) {
        serverErrors.push(`${res.status()} ${res.url()}`);
      }
    });

    const uniqueTestUserId = `00000000-0000-4000-8000-${Date.now().toString().slice(-12)}`;
    await context.addCookies([
      { name: 'careerpilot_session', value: 'active', url: BASE_URL },
      { name: 'careerpilot_user_id', value: uniqueTestUserId, url: BASE_URL },
    ]);

    // 1. Open /practice/oop
    await page.goto(`${BASE_URL}/practice/oop`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'OOP & System Design' })).toBeVisible({ timeout: 15000 });
    await expect(page.getByText('Showing 36 questions')).toBeVisible();
    await expect(page.getByText('Commonly asked topic').first()).toBeVisible();

    await page.screenshot({ path: `${SCREENSHOT_DIR}/practice-oop-problems.png`, fullPage: false });

    // 2. Test Filters (Topic = SOLID -> 6 questions, then All Topics -> 36)
    const selects = page.locator('select');
    await selects.nth(0).selectOption('SOLID');
    await expect(page.getByText('Showing 6 questions')).toBeVisible();
    await selects.nth(0).selectOption('all');
    await expect(page.getByText('Showing 36 questions')).toBeVisible();

    // 3. Test Overview Tab
    await page.getByRole('button', { name: /^Overview$/i }).click();
    await expect(page.getByText('Readiness Analytics')).toBeVisible();
    await expect(page.getByText('Verified Learning Resources')).toBeVisible();
    await expect(page.getByText('Free').first()).toBeVisible();
    await page.screenshot({ path: `${SCREENSHOT_DIR}/practice-oop-overview.png`, fullPage: false });

    // 4. Test Study Plan Tab + Day 1 persistence across reload
    await page.getByRole('button', { name: /Study Plan/i }).click();
    await expect(page.getByText('14-Day OOP & System Design Mastery Plan')).toBeVisible();
    const day1Btn = page.getByRole('button', { name: 'Mark Day 1 complete' });
    await day1Btn.click();
    await expect(page.getByText(/\/14 days/)).toBeVisible();

    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /Study Plan/i }).click();
    await expect(page.getByText(/1\/14 days/)).toBeVisible({ timeout: 10000 });

    expect(pageErrors).toEqual([]);
    expect(serverErrors).toEqual([]);

    // 5. Open Solve page for oop-001 & Submit
    await page.goto(`${BASE_URL}/practice/solve/oop-001`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('SOLID Principles Explained')).toBeVisible({ timeout: 15000 });
    await page.getByRole('button', { name: /Approach & Solution/i }).click();
    await expect(page.getByText('Key Takeaways')).toBeVisible();

    await page.getByRole('button', { name: /^Submit$/i }).click();
    await expect(page.getByText(/Solved recorded!/i)).toBeVisible({ timeout: 15000 });

    // 6. Verify Submissions Tab & Updated Score back on /practice/oop
    await page.goto(`${BASE_URL}/practice/oop`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /Submissions/i }).click();
    await expect(page.getByText('SOLID Principles Explained')).toBeVisible();
    await page.screenshot({ path: `${SCREENSHOT_DIR}/practice-oop-submissions.png`, fullPage: false });

    // Offline sandbox blocks external jsdelivr CDN for Monaco loader, which emits a benign Event error
    expect(pageErrors.filter((e) => e !== 'Event')).toEqual([]);
    expect(serverErrors).toEqual([]);
  });
});
