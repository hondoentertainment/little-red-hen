const { test, expect } = require('@playwright/test');

test.describe('Little Red Hen site', () => {
  test('loads home page without console errors', async ({ page }) => {
    const errors = [];
    page.on('console', msg => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    const resp = await page.goto('/');
    await expect(resp).not.toBeNull();
    await expect(page).toHaveTitle(/Little/i);
    expect(errors).toEqual([]);
  });

  test('loads admin page without console errors', async ({ page }) => {
    const errors = [];
    page.on('console', msg => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    const resp = await page.goto('/admin.html');
    await expect(resp).not.toBeNull();
    await expect(page.locator('body')).toBeVisible();
    expect(errors).toEqual([]);
  });
});
