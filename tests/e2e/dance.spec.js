import { expect, test } from '@playwright/test';

test.beforeEach(({ page }) => page.route((url) => url.hostname !== 'localhost', (route) => route.abort()));

test('feet move in time and the step list follows', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/dance.html#electric-slide');
  await expect(page.locator('#stepList li')).toHaveCount(18);
  await expect(page.locator('#roles')).toBeHidden();
  const before = await page.locator('#footR').getAttribute('style');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.locator('#stepList li').nth(2)).toHaveAttribute('aria-current', 'step', { timeout: 10000 });
  expect(await page.locator('#footR').getAttribute('style')).not.toBe(before);
  await page.getByRole('button', { name: 'Stop' }).click();
  await expect(page.getByRole('button', { name: 'Start' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('following starts on the other foot', async ({ page }) => {
  await page.goto('/dance.html');
  await expect(page.locator('#cueFoot')).toHaveText('Starts on the left foot');
  await page.getByRole('button', { name: 'Following' }).click();
  await expect(page.locator('#cueFoot')).toHaveText('Starts on the right foot');
});

test('the timing test scores arrow keys on the beat', async ({ page }) => {
  await page.goto('/dance.html#two-step');
  await page.getByRole('button', { name: 'Test my timing' }).click();
  // Press the key for each foot as the page moves it.
  await page.evaluate(() => {
    const list = document.querySelector('#stepList');
    const press = (key) => document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    new MutationObserver((changes) => {
      const row = changes.map(({ target }) => target).find((item) => item.hasAttribute('aria-current'));
      if (row) press(row.textContent.includes('left foot,') ? 'ArrowLeft' : 'ArrowRight');
    }).observe(list, { subtree: true, attributeFilter: ['aria-current'] });
  });
  const result = page.locator('#testResult');
  await expect(result).toBeVisible({ timeout: 20000 });
  expect(Number.parseInt(await result.textContent(), 10)).toBeGreaterThanOrEqual(12);
});

test('fits a phone and is linked from the lesson nights', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Add all seven nights to your calendar' })).toHaveAttribute('href', /weekly\.ics$/);
  await page.getByRole('link', { name: 'Practice the two-step' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Practice your steps');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});
