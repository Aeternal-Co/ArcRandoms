import { expect, test } from '@playwright/test';
import { downloadJson } from './helpers';

test('home selection starts one roll per visit and tier changes start immediately', async ({
  page,
}) => {
  await page.goto('/');
  const green = page
    .locator('.kit-grid:visible')
    .getByRole('link', { name: 'Roll an uncommon kit' });
  await green.hover();
  await expect(page.locator('.case-reveal:visible')).toHaveCount(0);
  await green.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/kits\/green$/);
  await expect(page.locator('.parallel-wheel')).toHaveCount(6);
  await expect(page.getByRole('button', { name: 'Roll an uncommon kit', exact: true })).toHaveCount(
    0,
  );
  await page.getByRole('button', { name: 'Skip reveal' }).click();
  await expect(page.locator('.result-overline')).toContainText('ROLL 01');
  const first = await downloadJson(page, 'Export kit JSON');
  await page.getByRole('navigation').getByRole('link', { name: 'Home', exact: true }).click();
  await page
    .locator('.kit-grid:visible')
    .getByRole('link', { name: 'Roll an uncommon kit' })
    .click();
  await expect(page.locator('.parallel-wheel')).toHaveCount(6);
  await page.getByRole('button', { name: 'Skip reveal' }).click();
  const second = await downloadJson(page, 'Export kit JSON');
  expect(second.data.generatedAt).not.toBe(first.data.generatedAt);
  await page.locator('.tier-switch').getByRole('link', { name: 'Rare', exact: true }).click();
  await expect(page.locator('.parallel-wheel')).toHaveCount(7);
  await page.getByRole('button', { name: 'Skip reveal' }).click();
  await expect(page.getByRole('button', { name: 'Reroll the entire kit' })).toBeVisible();
  await page.getByRole('button', { name: 'Reroll the entire kit' }).click();
  await expect(page.locator('.parallel-wheel')).toHaveCount(7);
});

test('a direct visit waits for item pools, starts once, and never unlocks audio by itself', async ({
  page,
}) => {
  let release!: () => void;
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/api/catalog', async (route) => {
    await released;
    const response = await route.fetch();
    const data = await response.json();
    await route.fulfill({ json: { ...data, source: 'test-fixture', stale: false } });
  });
  await page.addInitScript(() => {
    const NativeAudioContext = window.AudioContext;
    Reflect.set(window, '__autoAudioContexts', 0);
    window.AudioContext = class extends NativeAudioContext {
      constructor(options?: AudioContextOptions) {
        super(options);
        Reflect.set(window, '__autoAudioContexts', Reflect.get(window, '__autoAudioContexts') + 1);
      }
    };
  });
  await page.clock.install({ time: new Date('2026-12-19T12:00:00Z') });
  await page.clock.pauseAt(new Date('2026-12-19T12:01:00Z'));
  await page.goto('/kits/pink');
  await expect(page.getByRole('status').filter({ hasText: 'Loading item pools' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Roll an epic kit', exact: true })).toHaveCount(0);
  release();
  await expect(page.locator('.parallel-wheel')).toHaveCount(8);
  await page.getByRole('button', { name: 'Skip reveal' }).click();
  await expect(page.locator('.result-overline')).toContainText('ROLL 01');
  expect(await page.evaluate(() => Reflect.get(window, '__autoAudioContexts'))).toBe(0);
  await expect(page.getByRole('button', { name: 'Reroll the entire kit' })).toBeVisible();
});
