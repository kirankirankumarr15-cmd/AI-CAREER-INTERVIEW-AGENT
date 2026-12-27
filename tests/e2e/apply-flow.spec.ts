import { test, expect } from '@playwright/test';

test.describe('Apply for Jobs flow', () => {
  test('sidebar stays visible on View all companies and Prepare', async ({ page }) => {
    await page.context().addCookies([
      { name: 'careerpilot_session', value: 'active', domain: 'localhost', path: '/' },
      { name: 'careerpilot_user_role', value: 'student', domain: 'localhost', path: '/' },
      { name: 'careerpilot_user_id', value: 'e2e-student', domain: 'localhost', path: '/' },
    ]);

    await page.goto('/applications');
    await expect(page.locator('aside')).toBeVisible();

    const viewAllBtn = page.getByRole('button', { name: /View all companies/i });
    if (await viewAllBtn.isVisible()) {
      await viewAllBtn.click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await expect(page.locator('aside')).toBeVisible();
      await page.keyboard.press('Escape');
    }

    const prepareBtn = page.getByRole('button', { name: /^Prepare$/i }).first();
    if (await prepareBtn.isVisible()) {
      await prepareBtn.click();
      await expect(page).toHaveURL(/\/(apply|applications)\/prepare\//);
      await expect(page.locator('aside')).toBeVisible();
    }
  });
});
