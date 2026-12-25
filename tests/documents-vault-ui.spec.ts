import { test, expect } from '@playwright/test';

const BASE_URL = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3018';
const SCREENSHOT_DIR =
  process.env.PLAYWRIGHT_SCREENSHOT_DIR ||
  'C:/Users/kiran/.gemini/antigravity/brain/96b945bd-54de-45b6-9e0e-d6a288224d04';

test('Documents Vault: horizontal tabs, View/Download buttons, preview modal, and navigation persistence', async ({
  page,
  context,
}) => {
  const sampleDoc = {
    id: '11111111-1111-4111-8111-111111111111',
    name: 'Shreesha_Amathe_Resume.pdf',
    type: 'resume',
    file_path: '00000000-0000-4000-8000-000000000001/resume.pdf',
    mime_type: 'application/pdf',
    size_bytes: 22732,
    is_primary: false,
    created_at: new Date().toISOString(),
    signedUrl: 'https://example.com/signed.pdf',
  };

  await context.addCookies([
    { name: 'careerpilot_session', value: 'active', url: BASE_URL },
    { name: 'careerpilot_user_id', value: '00000000-0000-4000-8000-000000000001', url: BASE_URL },
  ]);

  await page.route('**/api/documents', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ documents: [sampleDoc] }),
    });
  });

  await page.route('**/api/documents/reports', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ reports: [] }),
    });
  });

  await page.route('**/api/documents/*/file*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/pdf',
      body: '%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF',
    });
  });

  await page.goto(`${BASE_URL}/documents`, { waitUntil: 'domcontentloaded' });

  // Verify horizontal tabs & visible action buttons
  await expect(page.getByRole('button', { name: /My Documents/i })).toBeVisible({ timeout: 15000 });
  await expect(page.getByRole('button', { name: /Upload Document/i })).toBeVisible();
  await expect(page.getByRole('button', { name: /Reports/i })).toBeVisible();
  await expect(page.getByText('Shreesha_Amathe_Resume.pdf')).toBeVisible();
  await expect(page.getByRole('button', { name: /^View$/i })).toBeVisible();
  await expect(page.getByRole('link', { name: /^Download$/i })).toBeVisible();

  await page.screenshot({ path: `${SCREENSHOT_DIR}/documents-vault-tabs.png`, fullPage: true });

  // Open Viewer Modal
  await page.getByRole('button', { name: /^View$/i }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.screenshot({ path: `${SCREENSHOT_DIR}/documents-vault-viewer.png`, fullPage: true });
  await page.getByRole('button', { name: 'Close preview' }).click();

  // Navigate to Dashboard and return to Documents Vault
  await page.goto(`${BASE_URL}/dashboard`, { waitUntil: 'domcontentloaded' });
  await page.goto(`${BASE_URL}/documents`, { waitUntil: 'domcontentloaded' });
  await expect(page.getByText('Shreesha_Amathe_Resume.pdf')).toBeVisible({ timeout: 15000 });
});
