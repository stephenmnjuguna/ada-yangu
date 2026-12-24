import { test, expect } from '@playwright/test';

test.describe('AdaYangu smoke', () => {
  test('bursar login → queue → retention → logout', async ({ page }) => {
    await page.goto('/login');

    await page.getByLabel(/school/i).fill('1');
    await page.getByLabel(/phone/i).fill('254700000555');
    await page.getByLabel(/password/i).fill('bursar-pass-2026');
    await page.getByRole('button', { name: /log.?in|sign.?in/i }).click();

    await page.waitForURL('**/queue');
    await expect(
      page.getByRole('heading', { name: /payments awaiting review/i })
    ).toBeVisible();

    await expect(page.getByRole('link', { name: 'Payments' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Learner support' })).toBeVisible();

    await page.getByRole('link', { name: 'Learner support' }).click();
    await page.waitForURL('**/retention');
    await expect(
      page.getByRole('heading', { name: /learner support/i })
    ).toBeVisible();

    await expect(
      page.getByText(/no learner may be refused attendance/i)
    ).toBeVisible();

    await page.getByRole('button', { name: /log out/i }).click();
    await page.waitForURL('**/login');
    await expect(
      page.getByRole('button', { name: /log.?in|sign.?in/i })
    ).toBeVisible();
  });

  test('logged-out visit to /queue redirects to /login', async ({ page }) => {
    await page.goto('/queue');
    await page.waitForURL('**/login');
  });

  test('logged-out visit to /retention redirects to /login', async ({ page }) => {
    await page.goto('/retention');
    await page.waitForURL('**/login');
  });

  test('parent statement link opens without login', async ({ page, browser }) => {
    // Log in as the bursar
    await page.goto('/login');
    await page.getByLabel(/school/i).fill('1');
    await page.getByLabel(/phone/i).fill('254700000555');
    await page.getByLabel(/password/i).fill('bursar-pass-2026');
    await page.getByRole('button', { name: /log.?in|sign.?in/i }).click();
    await page.waitForURL('**/queue');

    // Create a statement link via the API — uses the session cookie the
    // browser already holds.
    const created = await page.evaluate(async () => {
      const r = await fetch('/api/students/1/statement-link', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      return r.json() as Promise<{ token: string; path: string }>;
    });
    expect(created.token).toMatch(/^[0-9a-f]{64}$/);
    expect(created.path).toBe(`/statement/${created.token}`);

    // Open the link in a fresh context — no cookies, no session
    const parentContext = await browser.newContext();
    const parentPage = await parentContext.newPage();
    await parentPage.goto(created.path);
    await parentPage.waitForLoadState('networkidle');

    // The URL is the statement, not /login
    await expect(parentPage).toHaveURL(new RegExp(created.token));
    await expect(
      parentPage.getByRole('heading', { name: /payment history/i }),
    ).toBeVisible();

    // Staff nav is NOT shown to the parent
    await expect(parentPage.getByRole('link', { name: 'Payments' })).toHaveCount(0);
    await expect(parentPage.getByRole('link', { name: 'Learner support' })).toHaveCount(0);
    await expect(parentPage.getByRole('link', { name: 'SMS log' })).toHaveCount(0);
    await expect(parentPage.getByRole('button', { name: /log out/i })).toHaveCount(0);

    await parentContext.close();
  });
});