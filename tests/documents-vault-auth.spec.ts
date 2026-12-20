import { test, expect } from '@playwright/test';

const BASE_URL = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3012';

test.describe('Documents Vault Auth & Redirect', () => {
  test('logged-out visitor is redirected to /login with redirect=/documents', async ({ page }) => {
    const response = await page.goto(`${BASE_URL}/documents`, { waitUntil: 'domcontentloaded' });
    expect(page.url()).toContain('/login');
    expect(page.url()).toContain('redirect=%2Fdocuments');
    expect(response?.status()).toBeLessThan(400);
  });

  test('login page renders without errors', async ({ page }) => {
    const response = await page.goto(`${BASE_URL}/login?redirect=%2Fdocuments`, {
      waitUntil: 'domcontentloaded',
    });
    expect(response?.status()).toBe(200);
    await expect(page.locator('body')).toBeVisible();
  });
});
