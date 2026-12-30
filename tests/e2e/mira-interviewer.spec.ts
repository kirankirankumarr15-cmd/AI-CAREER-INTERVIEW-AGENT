import { test, expect } from '@playwright/test';

const ARTIFACT_DIR =
  'C:/Users/kiran/.gemini/antigravity/brain/96b945bd-54de-45b6-9e0e-d6a288224d04';
const BASE_URL =
  (globalThis as unknown as { process?: { env?: Record<string, string | undefined> } }).process
    ?.env?.PLAYWRIGHT_BASE_URL || 'http://localhost:3000';

test.describe('Mira Realistic AI Interviewer Room', () => {
  test('renders Mira canvas stage, honest 0% initial progress, captions, controls, and mobile layout', async ({
    page,
  }) => {
    test.setTimeout(60000);

    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message || String(err)));

    await page.context().addCookies([
      { name: 'careerpilot_session', value: 'active', domain: 'localhost', path: '/' },
      { name: 'careerpilot_user_role', value: 'student', domain: 'localhost', path: '/' },
      { name: 'careerpilot_user_id', value: 'e2e-mira-student', domain: 'localhost', path: '/' },
    ]);

    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto(`${BASE_URL}/interview/room`, { waitUntil: 'domcontentloaded' });

    const videoPanel = page.getByTestId('mira-video-panel');
    await expect(videoPanel).toBeVisible({ timeout: 20000 });
    await expect(videoPanel).toContainText('Mira');
    await expect(videoPanel).toContainText('AI Interviewer');
    await expect(videoPanel.locator('canvas')).toBeVisible();

    // Honest initial progress must be 0/8 (0%) when Question 1 appears
    const progressLabel = page.getByTestId('answered-progress-label');
    await expect(progressLabel).toContainText('0/8 Answered (0%)');

    // Candidate camera PiP placeholder must be visible without blocking Mira's face
    await expect(page.getByTestId('candidate-camera-pip')).toBeVisible();

    // Type and submit a structured answer -> progress should update
    await page.getByRole('button', { name: /Type Answer/i }).click();
    const textarea = page.locator('textarea').first();
    await textarea.fill(
      'I built a Next.js and PostgreSQL application with rate limiting, server-side caching, and automated Vitest coverage.'
    );
    const t0 = Date.now();
    await page.getByRole('button', { name: /Submit Answer/i }).click();

    await expect(progressLabel).toContainText('1/8 Answered (12.5%)', { timeout: 2500 });
    const turnLatencyMs = Date.now() - t0;
    console.log(`[Measured Turn Latency] ${turnLatencyMs}ms`);
    expect(turnLatencyMs).toBeLessThan(2000);
    await expect(page.getByText('Preparing your interview questions...')).toHaveCount(0);
    await videoPanel.scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);

    await page.screenshot({
      path: `${ARTIFACT_DIR}/mira-interview-desktop.png`,
      fullPage: false,
    });

    // Test mobile responsiveness (390x844) with zero horizontal overflow
    await page.setViewportSize({ width: 390, height: 844 });
    await videoPanel.scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 4
    );
    expect(hasOverflow).toBe(false);

    await page.screenshot({
      path: `${ARTIFACT_DIR}/mira-interview-mobile.png`,
      fullPage: false,
    });

    expect(pageErrors).toEqual([]);
  });
});
