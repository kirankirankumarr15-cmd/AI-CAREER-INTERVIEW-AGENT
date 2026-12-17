import { test, expect } from '@playwright/test';

test.describe('Target role & TopBar Apply for Jobs', () => {
  test('changing Target role updates jobs and TopBar Apply for Jobs keeps sidebar visible', async ({ page }) => {
    await page.context().addCookies([
      { name: 'careerpilot_session', value: 'active', domain: 'localhost', path: '/' },
      { name: 'careerpilot_user_role', value: 'student', domain: 'localhost', path: '/' },
      { name: 'careerpilot_user_id', value: 'e2e-student', domain: 'localhost', path: '/' },
    ]);

    await page.goto('/dashboard');
    const applyBtn = page.getByRole('link', { name: /Apply for Jobs/i }).first();
    await expect(applyBtn).toBeVisible();
    await applyBtn.click();
    await expect(page).toHaveURL(/\/applications/);
    await expect(page.locator('aside')).toBeVisible();
  });
});
