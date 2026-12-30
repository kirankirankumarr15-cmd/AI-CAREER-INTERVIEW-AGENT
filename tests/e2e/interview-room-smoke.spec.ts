import { test, expect } from '@playwright/test';

const BASE_URL =
  (globalThis as unknown as { process?: { env?: Record<string, string | undefined> } }).process
    ?.env?.PLAYWRIGHT_BASE_URL || 'http://localhost:3000';

test.describe('Interview Room & Sandbox stability', () => {
  test('opens /interview/room without AbortError and SQL sandbox responds cleanly', async ({
    page,
    request,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => {
      pageErrors.push(err.message || String(err));
    });

    await page.context().addCookies([
      { name: 'careerpilot_session', value: 'active', domain: 'localhost', path: '/' },
      { name: 'careerpilot_user_role', value: 'student', domain: 'localhost', path: '/' },
      { name: 'careerpilot_user_id', value: 'e2e-student', domain: 'localhost', path: '/' },
    ]);

    await page.goto(`${BASE_URL}/interview/room`, { waitUntil: 'domcontentloaded' });

    // Confirm first question renders cleanly without AbortError console errors
    await expect(
      page.getByText(/To (begin|get started), could you briefly introduce yourself/i).first()
    ).toBeVisible({
      timeout: 15000,
    });
    await page.waitForTimeout(3000);

    const abortErrors = [...consoleErrors, ...pageErrors].filter((msg) =>
      /AbortError|aborted without reason/i.test(msg)
    );
    expect(abortErrors).toEqual([]);
    expect(pageErrors).toEqual([]);

    // Verify SQL Sandbox route responds without hanging
    const sqlRes = await request.post(`${BASE_URL}/api/practice/sql`, {
      data: {
        sql: 'SELECT * FROM employees;',
        problemId: 'sql-1',
        mode: 'run',
      },
    });
    expect(sqlRes.status()).toBeLessThan(500);
  });
});
