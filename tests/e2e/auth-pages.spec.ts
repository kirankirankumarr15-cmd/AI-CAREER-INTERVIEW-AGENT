import { test, expect } from '@playwright/test';

const BASE_URL = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3023';
const SCREENSHOT_DIR =
  process.env.PLAYWRIGHT_SCREENSHOT_DIR ||
  'C:/Users/kiran/.gemini/antigravity/brain/96b945bd-54de-45b6-9e0e-d6a288224d04';

test('Auth Pages: unified campus background, branding, validation, navigation, and responsiveness', async ({
  page,
}) => {
  test.setTimeout(90_000);

  // 1. Login page (Student & Faculty/Admin/TPO tabs)
  await page.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle' });
  await expect(page.getByText('PESITM Shivamogga')).toBeVisible();
  await expect(page.getByText('PRISM PLACEMENT INTELLIGENCE')).toBeVisible();
  await page.getByRole('button', { name: /Faculty \/ TPO/i }).click();
  await expect(page.getByRole('button', { name: /^Admin$/i })).toBeVisible();
  await expect(page.getByRole('button', { name: /^TPO$/i })).toBeVisible();

  // Navigate to Faculty/TPO Create Account
  await page.getByRole('link', { name: /Create Account/i }).click();
  await page.waitForURL(/\/signup\?role=faculty/);
  await expect(page.getByText('PESITM Shivamogga')).toBeVisible();
  await expect(page.getByText('PRISM PLACEMENT INTELLIGENCE')).toBeVisible();
  await expect(page.getByRole('heading', { name: /Faculty \/ TPO Sign Up/i })).toBeVisible();

  const facultyBg = await page.evaluate(() => getComputedStyle(document.querySelector('div[style*="login-bg.jpg"]')!).backgroundImage);
  expect(facultyBg).toContain('login-bg.jpg');
  await page.screenshot({ path: `${SCREENSHOT_DIR}/auth-faculty-signup.png`, fullPage: false });

  // 2. Student Sign Up + Password Confirmation Validation + Back to Login
  await page.goto(`${BASE_URL}/signup`, { waitUntil: 'networkidle' });
  await expect(page.getByText('PESITM Shivamogga')).toBeVisible();
  await expect(page.getByText('PRISM PLACEMENT INTELLIGENCE')).toBeVisible();
  await expect(page.getByRole('heading', { name: /Student Sign Up/i })).toBeVisible();
  await page.screenshot({ path: `${SCREENSHOT_DIR}/auth-student-signup.png`, fullPage: false });

  await page.getByPlaceholder('Enter your full name').fill('Test Student');
  await page.getByPlaceholder('name@example.com').fill('student@pesitm.edu.in');
  await page.getByPlaceholder('Min 6 chars').fill('secret123');
  await page.getByPlaceholder('Re-enter password').fill('mismatch123');
  await page.getByRole('button', { name: /Create Account/i }).click();
  await expect(page.getByText('Passwords do not match.')).toBeVisible();

  // Mobile responsiveness check (no horizontal overflow)
  await page.setViewportSize({ width: 390, height: 844 });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  expect(overflow).toBe(false);

  // Back to Login navigation
  await page.getByRole('link', { name: /Already have an account\? Log In/i }).click();
  await page.waitForURL(/\/login/);

  // 3. Forgot Password / Reset Password page
  await page.goto(`${BASE_URL}/forgot-password`, { waitUntil: 'networkidle' });
  const fpBg = await page.evaluate(() => getComputedStyle(document.querySelector('div[style*="login-bg.jpg"]')!).backgroundImage);
  expect(fpBg).toContain('login-bg.jpg');
});
