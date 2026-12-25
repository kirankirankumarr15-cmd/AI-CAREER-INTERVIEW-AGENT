import { test, expect } from '@playwright/test';

const BASE_URL = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3015';
const SCREENSHOT_DIR =
  process.env.PLAYWRIGHT_SCREENSHOT_DIR ||
  'C:/Users/kiran/.gemini/antigravity/brain/96b945bd-54de-45b6-9e0e-d6a288224d04';

test('Job Matching -> Prepare Application opens /applications/prepare/[jobId] workspace', async ({
  page,
  context,
}) => {
  await context.addCookies([
    { name: 'careerpilot_session', value: 'active', url: BASE_URL },
    { name: 'careerpilot_user_id', value: '00000000-0000-4000-8000-000000000001', url: BASE_URL },
  ]);

  await page.route('**/api/applications', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, duplicate: false }),
    });
  });

  await page.route('**/api/jobs/prepare*', async (route) => {
    if (route.request().method() === 'GET') {
      await route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ error: 'Not found' }) });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        snapshot: {
          id: 'lemon-react-1',
          title: 'Senior React Full-stack Developer',
          company: 'Lemon.io',
          location: 'Remote',
          applyUrl: 'https://lemon.io/jobs/react',
        },
        kit: {
          overview: {
            companySummary: 'Lemon.io connects vetted engineers with startups.',
            roleSummary: 'Build full-stack React and Node.js applications.',
            requiredSkills: ['React', 'TypeScript', 'Node.js'],
            matchedSkills: ['React', 'TypeScript'],
            missingSkills: ['Node.js'],
            matchScore: 67,
            matchReason: 'Matches 2 of 3 key skills',
          },
          interviewPrep: {
            technicalQuestions: [{ question: 'Explain React reconciliation.', answer: 'Diffing virtual DOM trees.' }],
            hrQuestions: [{ question: 'Why remote work?', answer: 'High ownership and async focus.' }],
          },
          apply: { coverLetter: 'Dear Lemon.io Hiring Team...' },
        },
      }),
    });
  });

  await page.addInitScript(() => {
    sessionStorage.setItem(
      'prepare_job_lemon-react-1',
      JSON.stringify({
        id: 'lemon-react-1',
        title: 'Senior React Full-stack Developer',
        company: 'Lemon.io',
        location: 'Remote',
        applyUrl: 'https://lemon.io/jobs/react',
      })
    );
  });

  await page.goto(`${BASE_URL}/applications/prepare/lemon-react-1`, { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { name: 'Senior React Full-stack Developer' })).toBeVisible({ timeout: 15000 });
  await expect(page.getByText('Lemon.io').first()).toBeVisible();
  await page.screenshot({ path: `${SCREENSHOT_DIR}/prepare-workspace.png`, fullPage: true });
});
