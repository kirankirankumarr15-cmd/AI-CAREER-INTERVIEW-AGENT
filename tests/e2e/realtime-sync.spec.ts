import { test, expect, type BrowserContext } from '@playwright/test';

const ARTIFACT_DIR =
  'C:/Users/kiran/.gemini/antigravity/brain/96b945bd-54de-45b6-9e0e-d6a288224d04';
const BASE_URL =
  (globalThis as unknown as { process?: { env?: Record<string, string | undefined> } }).process
    ?.env?.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:3015';

async function setRoleCookies(
  context: BrowserContext,
  user: { id: string; email: string; role: string; fullName: string }
) {
  const urlObj = new URL(BASE_URL);
  await context.addCookies([
    { name: 'careerpilot_session', value: 'active', domain: urlObj.hostname, path: '/' },
    { name: 'careerpilot_user_id', value: encodeURIComponent(user.id), domain: urlObj.hostname, path: '/' },
    { name: 'careerpilot_user_email', value: encodeURIComponent(user.email), domain: urlObj.hostname, path: '/' },
    { name: 'careerpilot_user_role', value: encodeURIComponent(user.role), domain: urlObj.hostname, path: '/' },
    { name: 'careerpilot_user_name', value: encodeURIComponent(user.fullName), domain: urlObj.hostname, path: '/' },
  ]);
}

test.describe('Cross-Dashboard Real-Time Sync & Live Multi-Role User Activity', () => {
  test('syncs Student profile, project & weekly assignment CRUD and live multi-role activity without manual reload', async ({
    browser,
  }) => {
    test.setTimeout(90_000);
    const runId = Date.now();

    const studentUser = {
      id: `e2e-sync-student-${runId}`,
      email: `student.realtime.${runId}@pesitm.edu.in`,
      role: 'student',
      fullName: 'Student',
    };
    const facultyUser = {
      id: `e2e-sync-faculty-${runId}`,
      email: `faculty.realtime.${runId}@pesitm.edu.in`,
      role: 'faculty',
      fullName: 'Faculty',
    };
    const tpoUser = {
      id: `e2e-sync-tpo-${runId}`,
      email: `tpo.realtime.${runId}@pesitm.edu.in`,
      role: 'tpo',
      fullName: 'TPO',
    };
    const adminUser = {
      id: `e2e-sync-admin-${runId}`,
      email: `admin.realtime.${runId}@pesitm.edu.in`,
      role: 'admin',
      fullName: 'Admin',
    };

    const adminCtx = await browser.newContext();
    const tpoCtx = await browser.newContext();
    const facultyCtx = await browser.newContext();
    const studentCtx = await browser.newContext();
    const unauthCtx = await browser.newContext();

    try {
      await Promise.all([
        setRoleCookies(adminCtx, adminUser),
        setRoleCookies(tpoCtx, tpoUser),
        setRoleCookies(facultyCtx, facultyUser),
        setRoleCookies(studentCtx, studentUser),
      ]);

      // Security checks: unauthenticated API rejected (401); Student calling Admin API rejected (403)
      const unauthRes = await unauthCtx.request.get(`${BASE_URL}/api/admin/live-activity`);
      expect(unauthRes.status()).toBe(401);
      const stuAdminRes = await studentCtx.request.get(`${BASE_URL}/api/admin/live-activity`);
      expect(stuAdminRes.status()).toBe(403);

      const adminPage = await adminCtx.newPage();
      const tpoPage = await tpoCtx.newPage();
      const facultyPage = await facultyCtx.newPage();
      const studentPage = await studentCtx.newPage();

      // Open Admin Dashboard, TPO Dashboard, Faculty Monitor, and Student Profile concurrently
      await Promise.all([
        adminPage.goto(`${BASE_URL}/admin/dashboard`, { waitUntil: 'domcontentloaded' }),
        tpoPage.goto(`${BASE_URL}/tpo/dashboard`, { waitUntil: 'domcontentloaded' }),
        facultyPage.goto(`${BASE_URL}/faculty`, { waitUntil: 'domcontentloaded' }),
        studentPage.goto(`${BASE_URL}/profile`, { waitUntil: 'domcontentloaded' }),
      ]);

      // Wait for LIVE USER ACTIVITY in Admin Dashboard to reflect all 4 logged-in roles automatically
      const adminActivity = adminPage.getByTestId('live-user-activity-section');
      await expect(adminActivity).toBeVisible({ timeout: 15_000 });
      await expect(adminActivity).toContainText(studentUser.email, { timeout: 12_000 });
      await expect(adminActivity).toContainText(facultyUser.email, { timeout: 12_000 });
      await expect(adminActivity).toContainText(tpoUser.email, { timeout: 12_000 });
      await expect(adminActivity).toContainText(adminUser.email, { timeout: 12_000 });

      await expect(adminActivity.getByTestId(`live-user-row-${studentUser.email}`)).toContainText('ONLINE');
      await expect(adminActivity.getByTestId(`live-user-row-${tpoUser.email}`)).toContainText('TPO');
      await expect(adminActivity.getByTestId(`live-user-row-${facultyUser.email}`)).toContainText('FACULTY');
      await expect(adminActivity.getByTestId(`live-user-row-${adminUser.email}`)).toContainText('ADMIN');

      // Test 1: Student updates Profile Target Role & CGPA
      await studentPage.getByRole('button', { name: /Edit Profile/i }).click();
      const editForm = studentPage.locator('form').filter({ hasText: 'Save Changes' });
      await editForm.locator('input[type="number"]').fill('9.45');
      await editForm.locator('input[type="text"]').nth(1).fill('Cloud Security Architect');
      await editForm.getByRole('button', { name: /Save Changes/i }).click();
      await expect(studentPage.getByText(/Cloud Security Architect/i).first()).toBeVisible({ timeout: 8_000 });

      // Test 2: Student adds & updates Project, adds Weekly Assignment & marks Completed, adds Achievement
      const projectForm = studentPage.locator('form').filter({ has: studentPage.getByPlaceholder('Project title...') });
      await projectForm.getByPlaceholder('Project title...').fill('PRISM Zero-Trust Mesh');
      await projectForm.getByPlaceholder('Short summary...').fill('End-to-end real-time sync engine');
      await projectForm.getByPlaceholder('Tech (React, Node)').fill('Next.js, Supabase');
      await projectForm.getByRole('button', { name: /Add/i }).click();
      await expect(studentPage.getByText('PRISM Zero-Trust Mesh')).toBeVisible({ timeout: 8_000 });

      await studentPage.getByLabel('Edit PRISM Zero-Trust Mesh').click();
      await projectForm.getByPlaceholder('Project title...').fill('PRISM Zero-Trust Mesh v2');
      await projectForm.getByRole('button', { name: /^Update$/i }).click();
      await expect(studentPage.getByText('PRISM Zero-Trust Mesh v2')).toBeVisible({ timeout: 8_000 });

      const assignmentForm = studentPage.locator('form').filter({ has: studentPage.getByPlaceholder('Assignment title...') });
      await assignmentForm.getByPlaceholder('Assignment title...').fill('Week 5 Graph Traversal Lab');
      await assignmentForm.getByRole('button', { name: /Add/i }).click();
      await expect(studentPage.getByText(/Week 5 Graph Traversal Lab/)).toBeVisible({ timeout: 8_000 });

      await studentPage.getByLabel('Status for Week 5 Graph Traversal Lab').selectOption('completed');
      await expect(studentPage.getByText('1 / 1 Completed')).toBeVisible({ timeout: 8_000 });

      await studentPage.getByPlaceholder(/Achievement title/i).fill('SIH National Winner');
      await studentPage.getByRole('button', { name: /Add Achievement/i }).click();
      await expect(studentPage.getByText('SIH National Winner')).toBeVisible({ timeout: 8_000 });

      // Verify TPO Dashboard & Faculty Live Monitor reflect updates AUTOMATICALLY without page reload!
      await expect(tpoPage.getByText(studentUser.email).first()).toBeVisible({ timeout: 12_000 });
      await expect(tpoPage.getByText('Cloud Security Architect').first()).toBeVisible({ timeout: 12_000 });
      await expect(tpoPage.getByText('9.45').first()).toBeVisible({ timeout: 12_000 });

      await expect(facultyPage.getByText(studentUser.id.slice(0, 10)).first()).toBeVisible({ timeout: 12_000 });
      await expect(facultyPage.getByText('1/1').first()).toBeVisible({ timeout: 12_000 });

      // Open Student Detail on Admin Portal and check auto-sync on delete!
      const adminDetailPage = await adminCtx.newPage();
      await adminDetailPage.goto(`${BASE_URL}/admin/students/${studentUser.id}`, {
        waitUntil: 'domcontentloaded',
      });
      await expect(adminDetailPage.getByText('PRISM Zero-Trust Mesh v2')).toBeVisible({ timeout: 10_000 });
      await expect(adminDetailPage.getByText('Week 5 Graph Traversal Lab')).toBeVisible({ timeout: 10_000 });
      await expect(adminDetailPage.getByText('SIH National Winner')).toBeVisible({ timeout: 10_000 });

      await adminPage.screenshot({ path: `${ARTIFACT_DIR}/admin-live-user-activity.png`, fullPage: false });
      await tpoPage.screenshot({ path: `${ARTIFACT_DIR}/tpo-live-sync-dashboard.png`, fullPage: false });

      // Delete project on Student side -> verify Admin detail automatically removes it without reload
      await studentPage.getByLabel('Delete PRISM Zero-Trust Mesh v2').click();
      await expect(studentPage.getByText('PRISM Zero-Trust Mesh v2')).toHaveCount(0, { timeout: 8_000 });
      await expect(adminDetailPage.getByText('PRISM Zero-Trust Mesh v2')).toHaveCount(0, { timeout: 12_000 });

      // Test Multi-tab session: open Tab 2 for student, close Tab 1 -> still ONLINE -> logout Tab 2 -> OFFLINE
      const studentTab2 = await studentCtx.newPage();
      await studentTab2.goto(`${BASE_URL}/dashboard`, { waitUntil: 'domcontentloaded' });
      await adminPage.waitForTimeout(1000);
      await studentPage.close();
      await adminPage.waitForTimeout(1500);
      await expect(adminActivity.getByTestId(`live-user-row-${studentUser.email}`)).toContainText('ONLINE');

      // Explicit logout + closing the last open tab marks Student OFFLINE in Admin LIVE USER ACTIVITY automatically
      await studentTab2.close();
      const logoutRes = await studentCtx.request.post(`${BASE_URL}/api/auth/logout`, {
        data: { allSessions: true },
      });
      expect(logoutRes.ok()).toBeTruthy();
      await expect(adminActivity.getByTestId(`live-user-row-${studentUser.email}`)).toContainText(
        'OFFLINE',
        { timeout: 12_000 }
      );
    } finally {
      await Promise.all([
        adminCtx.close(),
        tpoCtx.close(),
        facultyCtx.close(),
        studentCtx.close(),
        unauthCtx.close(),
      ]);
    }
  });
});
