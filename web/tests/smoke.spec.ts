import { test, expect } from '@playwright/test';

test.describe('AdaYangu smoke', () => {
  test('bursar login → queue → retention → logout', async ({ page }) => {
    await page.goto('/login');

    await page.getByLabel(/phone number/i).fill('254700000555');
    await page.getByLabel(/password/i).fill('bursar-pass-2026');
    await page.getByRole('button', { name: /sign in|log in/i }).click();

    await page.waitForURL('**/queue');
    await expect(
      page.getByRole('heading', { name: /payments awaiting review/i })
    ).toBeVisible();

    // Nav links — the Batch 4c proof
    await expect(page.getByRole('link', { name: 'Payments' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Learner support' })).toBeVisible();

    // Navigate to retention via the new nav link
    await page.getByRole('link', { name: 'Learner support' }).click();
    await page.waitForURL('**/retention');
    await expect(
      page.getByRole('heading', { name: /learner support/i })
    ).toBeVisible();

    // Legal banner always shown
    await expect(
      page.getByText(/no learner may be refused attendance/i)
    ).toBeVisible();

    // Logout returns to login page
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
});