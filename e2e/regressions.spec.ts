import { test, expect } from '@playwright/test';
import { downloadJson } from './helpers';
import type { Loadout } from '../src/lib/types';
import { readFileSync } from 'node:fs';

test('all item wheels spin together for three seconds, without default or attachment wheels', async ({
  page,
}) => {
  await page.clock.install({ time: new Date('2026-12-19T12:00:00Z') });
  await page.goto('/kits/blue');
  await page.clock.pauseAt(new Date('2026-12-19T12:01:00Z'));
  await page.getByRole('button', { name: 'Roll a blue kit', exact: true }).click();
  const reveal = page.getByRole('region', { name: 'Kit reveal', exact: true });
  await expect(reveal.locator('.parallel-wheel')).toHaveCount(7);
  const titles = await reveal.locator('.parallel-wheel h3').allTextContents();
  expect(titles.slice(0, 6)).toEqual([
    'Weapon',
    'Augment',
    'Shield',
    'Medical supplies',
    'Grenade',
    'Utility',
  ]);
  expect(titles[6]).toMatch(/Ammo|Ammunition/);
  expect(titles.some((title) => /attachment|Bandage|Recharger/i.test(title))).toBe(false);
  const winners = await reveal.locator('.wheel-card[data-winner=true]>span').allTextContents();
  expect(winners).toHaveLength(7);
  const animations = await reveal.locator('.case-strip').evaluateAll((strips) =>
    strips.map((strip) => ({
      duration: getComputedStyle(strip).animationDuration,
      start: strip.getAnimations()[0]?.startTime,
    })),
  );
  expect(animations.every((animation) => animation.duration === '3s')).toBe(true);
  expect(new Set(animations.map((animation) => animation.start)).size).toBe(1);
  await page.clock.runFor(2999);
  await expect(reveal).toBeVisible();
  await expect(reveal.locator('.landed-selection.visible')).toHaveCount(0);
  await page.clock.runFor(1);
  await expect(reveal.locator('.landed-selection.visible')).toHaveCount(7);
  await page.clock.runFor(500);
  await expect(reveal).toHaveCount(0);
  await expect(page.locator('.reveal-result')).toBeFocused();
  const { data } = (await downloadJson(page, 'Export kit JSON')) as { data: Loadout };
  const visible = data.reveals!.filter((entry) => !entry.isDefault && entry.kind !== 'attachment');
  const catalog = JSON.parse(readFileSync('src/lib/seed-items.json', 'utf8')) as Array<{
    id: string;
    name: string;
  }>;
  expect(winners).toEqual(
    visible.map(
      (selection) => catalog.find((item) => item.id === selection.itemId)?.name ?? 'Empty slot',
    ),
  );
  expect(visible).toHaveLength(7);
  expect(visible.every((entry) => data.entries.some((item) => item.itemId === entry.itemId))).toBe(
    true,
  );
});
test('storage-disabled browsers can discover accounts and generate kits', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    for (const method of ['getItem', 'setItem', 'removeItem'])
      Object.defineProperty(Storage.prototype, method, {
        configurable: true,
        value: () => {
          throw new DOMException('Storage disabled', 'SecurityError');
        },
      });
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/signin');
  await expect(
    page.getByRole('status').filter({ hasText: 'All randomization features' }),
  ).toBeVisible();
  await page.goto('/kits/green');
  await page.getByRole('button', { name: 'Roll a green kit', exact: true }).click();
  await expect(page.getByLabel('Your complete kit is ready', { exact: true })).toBeVisible();
  await page.goto('/custom');
  await page.getByRole('button', { name: 'Start with a full kit' }).click();
  await page.getByRole('button', { name: 'Generate result', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Loadout equipment', exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});
test('malformed randomizer drafts and legacy exact builds are ignored', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    localStorage.setItem(
      'arc-randomizer-draft',
      JSON.stringify({ slots: [{ id: 'broken', pool: { length: 1 }, min: -3 }] }),
    );
    localStorage.setItem(
      'arc-workbench-draft',
      JSON.stringify({ loadout: { entries: [{ itemId: 'ferro', quantity: 3 }] } }),
    );
  });
  await page.goto('/custom');
  await expect(page.locator('.preset-slot')).toHaveCount(0);
  await expect(page.locator('.entry-editor')).toHaveCount(0);
  await page.getByRole('button', { name: 'Start with a full kit' }).click();
  await expect(page.locator('.preset-slot')).toHaveCount(7);
  expect(errors).toEqual([]);
});
