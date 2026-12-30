import { test, expect } from '@playwright/test';

const ARTIFACT_DIR =
  'C:/Users/kiran/.gemini/antigravity/brain/96b945bd-54de-45b6-9e0e-d6a288224d04';
const BASE_URL =
  (globalThis as unknown as { process?: { env?: Record<string, string | undefined> } }).process
    ?.env?.PLAYWRIGHT_BASE_URL || 'http://localhost:3000';

test.describe('Prepare Application - Company Prep', () => {
  test('renders dynamic Company Prep for GitLab, supports expandable Q&A, and updates for Microsoft', async ({
    page,
  }) => {
    test.setTimeout(60000);
    await page.context().addCookies([
      { name: 'careerpilot_session', value: 'active', domain: 'localhost', path: '/' },
      { name: 'careerpilot_user_role', value: 'student', domain: 'localhost', path: '/' },
      { name: 'careerpilot_user_id', value: 'e2e-student', domain: 'localhost', path: '/' },
    ]);

    await page.addInitScript(() => {
      sessionStorage.setItem(
        'prepare_job_e2e-gitlab-backend',
        JSON.stringify({
          id: 'e2e-gitlab-backend',
          title: 'Associate Backend Engineer',
          company: 'GitLab',
          location: 'Remote, United Kingdom',
          source: 'Greenhouse (gitlab)',
          applyUrl: 'https://about.gitlab.com/jobs/',
          description:
            'Build scalable DevSecOps backend features using Ruby on Rails, Go, PostgreSQL, Redis, and Docker.',
          requiredSkills: ['Ruby on Rails', 'Go', 'PostgreSQL', 'Docker'],
        })
      );
      sessionStorage.setItem(
        'prepare_job_e2e-microsoft-sec',
        JSON.stringify({
          id: 'e2e-microsoft-sec',
          title: 'Cybersecurity Analyst',
          company: 'Microsoft',
          location: 'Bengaluru, India',
          source: 'Careers',
          applyUrl: 'https://careers.microsoft.com/',
          description:
            'Monitor SIEM alerts, investigate OWASP vulnerabilities, manage IAM controls, and harden Linux hosts.',
          requiredSkills: ['SIEM', 'OWASP', 'IAM', 'Linux'],
        })
      );
    });

    // 1. Open GitLab Company Prep
    await page.goto(`${BASE_URL}/applications/prepare/e2e-gitlab-backend?tab=company`, {
      waitUntil: 'domcontentloaded',
    });

    const tabRoot = page.getByTestId('company-prep-tab');
    await expect(tabRoot).toBeVisible({ timeout: 25000 });
    await expect(tabRoot.getByRole('heading', { name: 'GitLab' })).toBeVisible();
    await expect(tabRoot).toContainText('Associate Backend Engineer');
    await expect(tabRoot).toContainText('Company Overview');
    await expect(tabRoot).toContainText('Interview Process Timeline');
    await expect(tabRoot).toContainText('Tech Stack & Skill Gap Analysis');
    await expect(tabRoot).toContainText('Personalised Interview Preparation');

    // Verify all 6 question categories & counts
    await expect(page.getByRole('button', { name: /Technical \(15\)/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Coding \(10\)/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /HR \(10\)/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Behavioral STAR \(5\)/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Company-Specific \(5\)/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Ask Interviewer \(5\)/i })).toBeVisible();

    // Verify action buttons
    await expect(page.getByRole('button', { name: /Start Company Mock Interview/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Refresh Company Research/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Download Preparation PDF/i })).toBeVisible();

    // Expand first technical question
    const firstTechBtn = tabRoot.locator('button').filter({ hasText: /^1\./ }).first();
    await firstTechBtn.click();
    await expect(tabRoot).toContainText('Model Answer:');

    // Switch to Coding tab and expand first coding question
    await page.getByRole('button', { name: /Coding \(10\)/i }).click();
    const firstCodingBtn = tabRoot.locator('button').filter({ hasText: /^1\./ }).first();
    await firstCodingBtn.click();
    await expect(tabRoot).toContainText('Approach:');

    await page.screenshot({
      path: `${ARTIFACT_DIR}/company-prep-gitlab.png`,
      fullPage: false,
    });

    // 2. Switch to Microsoft Cybersecurity Analyst and verify fresh company content
    await page.goto(`${BASE_URL}/applications/prepare/e2e-microsoft-sec?tab=company`, {
      waitUntil: 'domcontentloaded',
    });

    const msRoot = page.getByTestId('company-prep-tab');
    await expect(msRoot).toBeVisible({ timeout: 25000 });
    await expect(msRoot.getByRole('heading', { name: 'Microsoft' })).toBeVisible();
    await expect(msRoot).toContainText('Cybersecurity Analyst');

    // 3. Mobile responsiveness check
    await page.setViewportSize({ width: 390, height: 844 });
    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 4
    );
    expect(hasHorizontalOverflow).toBe(false);

    await page.screenshot({
      path: `${ARTIFACT_DIR}/company-prep-mobile.png`,
      fullPage: false,
    });
  });
});
