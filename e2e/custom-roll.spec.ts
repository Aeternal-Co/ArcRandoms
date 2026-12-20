import { expect, test } from '@playwright/test';
import { downloadJson } from './helpers';

test('creating a randomizer opens a paid-kit-sized rolling page and edits change the next roll', async ({
  page,
}) => {
  await page.clock.install({ time: new Date('2026-12-19T12:00:00Z') });
  await page.clock.pauseAt(new Date('2026-12-19T12:01:00Z'));
  await page.goto('/custom');
  await page.getByRole('button', { name: 'Start with a full kit', exact: true }).click();
  await expect(page.locator('.equipment')).toHaveCount(0);
  await page.getByRole('button', { name: 'Create randomizer', exact: true }).click();
  await expect(page).toHaveURL(/\/custom\/roll$/);
  const reveal = page.getByRole('region', { name: 'Kit reveal', exact: true });
  await expect
    .poll(async () => {
      await page.clock.runFor(50);
      return reveal.locator('.parallel-wheel').count();
    })
    .toBe(6);
  await expect(page.locator('.preset-slot')).toHaveCount(0);
  const width = await page
    .locator('.custom-roll-stage')
    .evaluate((element) => element.getBoundingClientRect().width);
  const paidPage = await page.context().newPage();
  await paidPage.goto('/kits/green');
  const paidWidth = await paidPage
    .locator('.roll-main')
    .evaluate((element) => element.getBoundingClientRect().width);
  expect(width).toBeCloseTo(paidWidth, 0);
  await paidPage.close();
  await page.getByRole('button', { name: 'Skip reveal' }).click();
  await expect(
    page.getByLabel('Your custom randomizer result is ready', { exact: true }),
  ).toBeFocused();
  expect((await downloadJson(page, 'Export result JSON')).entries).toHaveLength(7);
  await page.getByRole('button', { name: 'Edit randomizer' }).click();
  await page.getByRole('button', { name: 'Remove grenade slot 6', exact: true }).click();
  await expect(page.locator('.preset-slot')).toHaveCount(6);
  await page.getByRole('button', { name: 'Create randomizer', exact: true }).click();
  await expect
    .poll(async () => {
      await page.clock.runFor(50);
      return reveal.locator('.parallel-wheel').count();
    })
    .toBe(5);
  await page.getByRole('button', { name: 'Skip reveal' }).click();
  expect((await downloadJson(page, 'Export result JSON')).entries).toHaveLength(6);
  await page.getByRole('button', { name: 'Reroll the entire randomizer' }).click();
  await expect(reveal.locator('.parallel-wheel')).toHaveCount(5);
  await page.getByRole('button', { name: 'Skip reveal' }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('guest rules survive creation and editing when browser storage is unavailable', async ({
  page,
}) => {
  await page.addInitScript(() => {
    for (const method of ['getItem', 'setItem'])
      Object.defineProperty(Storage.prototype, method, {
        configurable: true,
        value() {
          throw new Error('Storage unavailable');
        },
      });
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/custom');
  await page.getByRole('button', { name: 'Start with a full kit' }).click();
  await page.getByRole('button', { name: 'Create randomizer', exact: true }).click();
  await expect(page.locator('.case-strip').first()).toBeVisible();
  expect(
    await page
      .locator('.case-strip')
      .first()
      .evaluate((el) => getComputedStyle(el).animationDuration),
  ).toBe('5s');
  await expect(page.getByLabel('Spin animations', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Skip reveal', exact: true }).click();
  await expect(
    page.getByLabel('Your custom randomizer result is ready', { exact: true }),
  ).toBeVisible();
  expect((await downloadJson(page, 'Export result JSON')).entries).toHaveLength(7);
  await page.getByRole('button', { name: 'Edit randomizer' }).click();
  await expect(page.locator('.preset-slot')).toHaveCount(7);
});

test('missing and malformed drafts show a setup link instead of an empty roller', async ({
  page,
}) => {
  await page.goto('/custom/roll');
  await expect(
    page.getByRole('alert').filter({ hasText: 'Create a custom randomizer before' }),
  ).toBeVisible();
  await expect(
    page.locator('.custom-roll-stage').getByRole('link', { name: 'Create a randomizer' }),
  ).toHaveAttribute('href', '/custom');
  await page.evaluate(() => localStorage.setItem('arc-randomizer-draft', '{"slots": "bad"}'));
  await page.reload();
  await expect(page.getByRole('alert').filter({ hasText: 'could not be read' })).toBeVisible();
  await expect(page.locator('.equipment')).toHaveCount(0);
});

test('a saved rolling link loads only an owned record and never falls back to a guest draft', async ({
  page,
}) => {
  const own = '00000000-0000-4000-8000-000000000001';
  const other = '00000000-0000-4000-8000-000000000002';
  const data = {
    slots: [
      {
        id: 'utility',
        category: 'utility',
        pool: ['door-blocker'],
        min: 1,
        max: 1,
        optional: false,
      },
    ],
  };
  await page.addInitScript(
    (data) => localStorage.setItem('arc-randomizer-draft', JSON.stringify(data)),
    data,
  );
  await page.route('**/api/saved*', (route) =>
    route.fulfill({
      json: {
        records: [
          {
            id: own,
            name: 'Owned randomizer',
            kind: 'preset',
            data,
            createdAt: '2026-12-19T00:00:00.000Z',
            updatedAt: '2026-12-19T00:00:00.000Z',
          },
        ],
      },
    }),
  );
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/custom/roll?id=${other}`);
  await expect(
    page.getByRole('alert').filter({ hasText: 'unavailable in your account' }),
  ).toBeVisible();
  await expect(page.locator('.equipment')).toHaveCount(0);
  await page.goto(`/custom/roll?id=${own}`);
  await expect(
    page.getByLabel('Your custom randomizer result is ready', { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Owned randomizer.');
  expect((await downloadJson(page, 'Export result JSON')).entries).toEqual([
    { itemId: 'door-blocker', quantity: 1 },
  ]);
});
