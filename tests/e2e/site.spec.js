import { expect, test } from '@playwright/test';

const watchErrors = (page) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  return errors;
};

// The page must work without its remote font and map.
const blockRemote = (page) => page.route((url) => url.hostname !== 'localhost', (route) => route.abort());

/** Stands in for js/store.js with an in-memory database that starts signed out. */
const fakeStore = `
  const data = { shows: [{ id: 's1', date: '2027-01-01', bandName: '<b>Test</b> Band', time: 'Music 9 PM', cover: '$10' }], weeklyEvents: [] };
  let notify;
  export const isConfigured = true;
  export const openStore = async () => ({
    app: {},
    listShows: async (from) => data.shows.filter((s) => s.date >= from).sort((a, b) => a.date.localeCompare(b.date)),
    listWeekly: async () => [...data.weeklyEvents],
    save: async (kind, id, record) => {
      if (id) Object.assign(data[kind].find((r) => r.id === id), record);
      else data[kind].push({ id: String(Math.random()), ...record });
    },
    addAll: async (kind, records) => { for (const r of records) data[kind].push({ id: String(Math.random()), ...r }); },
    remove: async (kind, id) => { data[kind] = data[kind].filter((r) => r.id !== id); },
  });
  export const openAuth = async () => ({
    onChange: (callback) => { notify = callback; callback(null); },
    signIn: async (email, password) => { if (password !== 'correct') throw new Error('no'); notify({ email }); },
    signOut: async () => notify(null),
  });`;
const useFakeStore = (page) =>
  page.route('**/js/store.js', (route) => route.fulfill({ contentType: 'text/javascript', body: fakeStore }));

test.beforeEach(async ({ page }) => {
  await blockRemote(page);
  await page.clock.setFixedTime(new Date('2026-12-30T04:00:00Z')); // Tuesday Dec 29, 8 PM in Seattle
});

test('shows tonight and the coming nights with no database', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/');
  await expect(page.locator('#openStatus')).toHaveText('Open now until midnight');
  await expect(page.locator('.hero-show')).toHaveCount(3);
  await expect(page.locator('.hero-show').first()).toContainText('Bluegrass Jam');
  await expect(page.locator('.show-card')).toHaveCount(21);
  expect(errors).toEqual([]);
});

test('search, filter and open a night', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/');
  await page.getByLabel('Search shows').fill('karaoke');
  await expect(page.locator('.show-card')).toHaveCount(3);
  await page.getByRole('button', { name: 'This Week' }).click();
  await expect(page.locator('.show-card')).toHaveCount(1);
  await page.locator('.show-card').click();
  const dialog = page.getByRole('dialog', { name: 'Karaoke Night' });
  await expect(dialog).toContainText('Wednesday, Dec 30, 2026');
  await expect(dialog.getByRole('link', { name: 'Add to calendar' })).toHaveAttribute('download', 'little-red-hen-2026-12-30.ics');
  const download = page.waitForEvent('download');
  await dialog.getByRole('link', { name: 'Add to calendar' }).click();
  expect((await download).suggestedFilename()).toBe('little-red-hen-2026-12-30.ics');
  expect(errors).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(page.locator('.show-card')).toBeFocused();
});

test('adds booked shows from the database and escapes them', async ({ page }) => {
  await useFakeStore(page);
  await page.goto('/');
  await expect(page.locator('.show-card', { hasText: '<b>Test</b> Band' })).toHaveCount(1);
});

test('fits a phone and opens the menu', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.locator('.hero-show').last()).toBeInViewport({ ratio: 0.5 });
  await expect(page.locator('#mobileTonightBanner')).toContainText('Tonight: Bluegrass Jam');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await page.getByRole('button', { name: 'Menu' }).click();
  await expect(page.locator('#navMenu').getByRole('link', { name: 'Specials' })).toBeInViewport();
});

test('admin explains when sign-in is not set up', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/admin.html');
  await expect(page.getByText('Sign-in is not set up yet')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign In' })).toBeDisabled();
  expect(errors).toEqual([]);
});

test('admin can sign in, then add, edit and delete a show', async ({ page }) => {
  await useFakeStore(page);
  await page.goto('/admin.html');
  await expect(page.locator('#appLayout')).toBeHidden();
  await page.getByLabel('Email').fill('staff@example.com');
  await page.getByLabel('Password').fill('wrong');
  await page.getByRole('button', { name: 'Sign In' }).click();
  await expect(page.getByText('did not work')).toBeVisible();
  await page.getByLabel('Password').fill('correct');
  await page.getByRole('button', { name: 'Sign In' }).click();

  await expect(page.locator('#loginScreen')).toBeHidden();

  await page.getByRole('button', { name: 'Upcoming Shows' }).click();
  await page.getByRole('button', { name: '+ Add Show' }).first().click();
  await page.getByLabel('Date').fill('2027-01-02');
  await page.getByLabel('Band / Event Name').fill('New Band');
  await page.getByLabel('Time').first().fill('Music 9 PM');
  await page.getByLabel('Cover').fill('$10');
  await page.getByRole('button', { name: 'Save Show' }).click();
  await expect(page.locator('#showsBody tr')).toHaveCount(2);

  await page.getByRole('button', { name: 'Edit New Band' }).click();
  await page.getByLabel('Band / Event Name').fill('Newer Band');
  await page.getByRole('button', { name: 'Save Show' }).click();
  await expect(page.locator('#showsBody')).toContainText('Newer Band');

  await page.getByRole('button', { name: 'Delete Newer Band' }).click();
  await page.locator('#confirmDeleteBtn').click();
  await expect(page.locator('#showsBody tr')).toHaveCount(1);

  await page.getByRole('button', { name: 'Weekly Events' }).click();
  await expect(page.locator('#addWeekly')).toBeHidden();
  await page.getByRole('button', { name: 'Copy the built-in schedule' }).click();
  await expect(page.locator('.event-card')).toHaveCount(7);
  await expect(page.locator('#addWeekly')).toBeVisible();

  // Friday's text starts with the cover charge time; its start stays 9 PM unless the time is edited.
  const saved = () => page.evaluate(async () => (await (await import('/js/store.js')).openStore()).listWeekly());
  const friday = async () => (await saved()).find((event) => event.day === 'Friday');
  const editFriday = async (label, value) => {
    await page.locator('.event-card', { hasText: 'Friday' }).getByRole('button', { name: 'Edit' }).click();
    await page.locator('#eventModal').getByLabel(label).fill(value);
    await page.locator('#eventForm [type="submit"]').click();
    await expect(page.locator('#eventModal')).not.toHaveClass(/open/);
  };
  await editFriday('Description', 'Two bands tonight.');
  expect(await friday()).toMatchObject({ description: 'Two bands tonight.', starts: '21:00' });
  await editFriday('Time', 'Band 8:30 PM');
  expect((await friday()).starts).toBe('20:30');
});
