import { test, expect } from '@playwright/test';

const BASE_URL = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3017';

test('Job Matching: clicking company card updates details and Prepare Application navigates', async ({
  page,
  context,
}) => {
  await context.addCookies([
    { name: 'careerpilot_session', value: 'active', url: BASE_URL },
    { name: 'careerpilot_user_id', value: '00000000-0000-4000-8000-000000000001', url: BASE_URL },
  ]);

  await page.route('**/api/jobs/discover*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        jobs: [
          {
            id: 'lemon-1',
            company: 'Lemon.io',
            title: 'Senior React Full-stack Developer',
            location: 'Remote',
            workMode: 'Remote',
            source: 'Remotive Public API',
            applyUrl: 'https://lemon.io/jobs/react',
            description: 'React and TypeScript role.',
          },
          {
            id: 'cf-1',
            company: 'Cloudflare',
            title: 'Account Executive, Start Ups',
            location: 'Hybrid',
            workMode: 'Hybrid',
            source: 'Greenhouse (cloudflare)',
            applyUrl: 'https://boards.greenhouse.io/cloudflare/jobs/1',
            description: 'Cloudflare sales role.',
          },
        ],
      }),
    });
  });

  await page.route('**/api/applications', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, duplicate: false }),
    });
  });

  await page.goto(`${BASE_URL}/jobs`, { waitUntil: 'domcontentloaded' });
  await expect(page.getByText('Cloudflare').first()).toBeVisible({ timeout: 15000 });

  // Click Cloudflare company card
  await page.getByText('Cloudflare').first().click();
  await expect(page.locator('#job-details-panel').getByText('Account Executive, Start Ups')).toBeVisible();

  // Click Prepare Application
  await page.locator('#job-details-panel').getByRole('button', { name: /Prepare Application/i }).click();
  await page.waitForURL('**/applications/prepare/cf-1', { timeout: 15000 });
  expect(page.url()).toContain('/applications/prepare/cf-1');
});
