import { test, expect } from '@playwright/test';
import { downloadJson } from './helpers';
import type { KitDefinition, KitTier, Loadout } from '../src/lib/types';
import { readFileSync } from 'node:fs';

test('five-second wheels start 0.5 seconds apart, without ammo, default or attachment wheels', async ({
  page,
}) => {
  await page.clock.install({ time: new Date('2026-12-19T12:00:00Z') });
  await page.clock.pauseAt(new Date('2026-12-19T12:01:00Z'));
  await page.goto('/kits/blue');
  const reveal = page.getByRole('region', { name: 'Kit reveal', exact: true });
  await expect(reveal.locator('.parallel-wheel')).toHaveCount(7);
  const titles = await reveal.locator('.parallel-wheel h3').allTextContents();
  expect(titles).toEqual([
    'Weapon',
    'Augment',
    'Shield',
    'Medical supplies',
    'Grenade',
    'Utility',
    'Random item',
  ]);
  expect(titles.some((title) => /attachment|Bandage|Recharger|Ammo/i.test(title))).toBe(false);
  const winners = await reveal.locator('.wheel-card[data-winner=true]>span').allTextContents();
  expect(winners).toHaveLength(7);
  const animations = await reveal.locator('.case-strip').evaluateAll((strips) =>
    strips.map((strip) => ({
      duration: getComputedStyle(strip).animationDuration,
      delay: getComputedStyle(strip).animationDelay,
    })),
  );
  expect(animations.every((animation) => animation.duration === '5s')).toBe(true);
  expect(animations.map((animation) => animation.delay)).toEqual([
    '0s',
    '0.5s',
    '1s',
    '1.5s',
    '2s',
    '2.5s',
    '3s',
  ]);
  await page.clock.runFor(4999);
  await expect(reveal).toBeVisible();
  await expect(reveal.locator('.landed-selection.visible')).toHaveCount(0);
  await page.clock.runFor(1);
  await expect(reveal.locator('.landed-selection.visible')).toHaveCount(1);
  for (let count = 2; count <= 7; count++) {
    await page.clock.runFor(499);
    await expect(reveal.locator('.landed-selection.visible')).toHaveCount(count - 1);
    await page.clock.runFor(1);
    await expect(reveal.locator('.landed-selection.visible')).toHaveCount(count);
  }
  await page.clock.runFor(499);
  await expect(reveal).toBeVisible();
  await page.clock.runFor(1);
  await expect(reveal).toHaveCount(0);
  await expect(page.locator('.reveal-result')).toBeFocused();
  const { data } = (await downloadJson(page, 'Export kit JSON')) as { data: Loadout };
  const catalog = JSON.parse(readFileSync('src/lib/seed-items.json', 'utf8')) as Array<{
    id: string;
    name: string;
    category: string;
    stackSize: number;
  }>;
  const visible = data.reveals!.filter(
    (entry) =>
      !entry.isDefault &&
      entry.kind !== 'attachment' &&
      catalog.find((item) => item.id === entry.itemId)?.category !== 'ammo',
  );
  expect(winners).toEqual(
    visible.map(
      (selection) => catalog.find((item) => item.id === selection.itemId)?.name ?? 'Empty slot',
    ),
  );
  expect(visible).toHaveLength(7);
  expect(visible.every((entry) => data.entries.some((item) => item.itemId === entry.itemId))).toBe(
    true,
  );
  const ammo = data.entries.find(
    (entry) => catalog.find((item) => item.id === entry.itemId)?.category === 'ammo',
  )!;
  expect(ammo.quantity).toBe(catalog.find((item) => item.id === ammo.itemId)!.stackSize * 2);
  await expect(page.getByRole('region', { name: 'Loadout equipment', exact: true })).toContainText(
    catalog.find((item) => item.id === ammo.itemId)!.name,
  );
});
test('Epic extra herbals and mines have their own rolls and merge into physical inventory stacks', async ({
  page,
}) => {
  const response = await page.request.get('/api/catalog');
  expect(response.ok()).toBe(true);
  const catalog = await response.json();
  const kits = catalog.kits as Record<KitTier, KitDefinition>;
  const medical = kits.pink.pools.find((pool) => pool.category === 'medical' && !pool.isDefault)!;
  medical.itemIds = ['herbal-bandage'];
  medical.min = medical.max = 2;
  const utility = kits.pink.pools.find((pool) => pool.category === 'utility')!;
  utility.itemIds = ['gas-mine', 'snap-hook'];
  utility.itemWeights = { 'gas-mine': 1, 'snap-hook': 0 };
  const bonus = kits.pink.pools.filter((pool) => pool.category === 'random');
  bonus[0].itemIds = ['sterilized-bandage'];
  bonus[1].itemIds = ['door-blocker'];
  for (const pool of bonus) pool.min = pool.max = 1;
  await page.route('**/api/catalog', (route) =>
    route.fulfill({
      json: {
        items: catalog.items,
        kits,
        source: 'test-fixture',
        updatedAt: '2026-12-19T00:00:00Z',
        stale: false,
      },
    }),
  );
  await page.addInitScript(() => {
    Math.random = () => 0;
  });
  const catalogReady = page.waitForResponse('**/api/catalog');
  await page.goto('/kits/pink');
  await catalogReady;
  await expect(page.getByText('Cached catalog', { exact: true })).toBeVisible();
  const wheels = page
    .getByRole('region', { name: 'Kit reveal', exact: true })
    .locator('.parallel-wheel');
  await expect(wheels).toHaveCount(8);
  await expect(wheels.getByRole('heading', { name: 'Random item 1', exact: true })).toHaveCount(1);
  await expect(wheels.getByRole('heading', { name: 'Random item 2', exact: true })).toHaveCount(1);
  await expect(wheels.getByRole('heading', { name: 'Herbal Bandage', exact: true })).toHaveCount(1);
  await expect(wheels.getByRole('heading', { name: 'Gas Mine', exact: true })).toBeVisible();
  await expect(wheels.getByRole('heading', { name: /^Bandage$|Shield Recharger/ })).toHaveCount(0);
  await expect(wheels.locator('.wheel-card[data-winner=true]>span')).not.toContainText([
    'Snap Hook',
  ]);
  await page.getByRole('button', { name: 'Skip reveal', exact: true }).click();
  const { data } = (await downloadJson(page, 'Export kit JSON')) as { data: Loadout };
  const herbals = data.entries.filter((entry) => entry.itemId === 'herbal-bandage');
  expect(herbals).toHaveLength(2);
  expect(herbals.reduce((sum, entry) => sum + entry.quantity, 0)).toBe(5);
  expect(data.entries.find((entry) => entry.itemId === 'gas-mine')?.quantity).toBe(1);
  expect(data.entries.find((entry) => entry.itemId === 'sterilized-bandage')?.quantity).toBe(1);
  expect(data.entries.find((entry) => entry.itemId === 'door-blocker')?.quantity).toBe(1);
  expect(data.entries.some((entry) => ['snap-hook', 'wolfpack'].includes(entry.itemId))).toBe(
    false,
  );
  const herbalTiles = page
    .locator('.inventory-item')
    .filter({ has: page.locator('strong', { hasText: /^Herbal Bandage$/ }) });
  await expect(herbalTiles).toHaveCount(1);
  await expect(herbalTiles.locator('.inventory-quantity')).toHaveText('×5');
  await expect(page.locator('.loadout-warnings')).toHaveCount(0);
});

test('Epic gives light shields only to light-only pink augments', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const response = await page.request.get('/api/catalog');
  expect(response.ok()).toBe(true);
  const catalog = await response.json();
  const kits = catalog.kits as Record<KitTier, KitDefinition>;
  const augmentPool = kits.pink.pools.find((pool) => pool.category === 'augment')!;
  const shieldPool = kits.pink.pools.find((pool) => pool.category === 'shield')!;
  shieldPool.itemIds = ['light-shield', 'medium-shield', 'heavy-shield'];
  await page.route('**/api/catalog', (route) => route.fulfill({ json: catalog }));
  for (const id of ['looting-mk3-cautious', 'tactical-mk3-revival', 'combat-mk3-aggressive']) {
    augmentPool.itemIds = [id];
    await page.goto('/kits/pink');
    await page.getByRole('button', { name: 'Skip reveal', exact: true }).click();
    await expect(page.getByLabel('Your complete kit is ready', { exact: true })).toBeVisible();
    const { data } = (await downloadJson(page, 'Export kit JSON')) as { data: Loadout };
    expect(data.entries.some((entry) => entry.itemId === id)).toBe(true);
    const shield = data.reveals!.find((reveal) => reveal.label === 'Shield')!;
    if (id === 'combat-mk3-aggressive') {
      expect(['medium-shield', 'heavy-shield']).toContain(shield.itemId);
      expect(shield.eligibleItemIds).not.toContain('light-shield');
    } else {
      expect(shield.itemId).toBe('light-shield');
      expect(shield.eligibleItemIds).toEqual(['light-shield']);
    }
    await expect(page.locator('.loadout-warnings')).toHaveCount(0);
  }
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
  await expect(page.getByLabel('Your complete kit is ready', { exact: true })).toBeVisible();
  await page.goto('/custom');
  await page.getByRole('button', { name: 'Start with a full kit' }).click();
  await page.getByRole('button', { name: 'Create randomizer', exact: true }).click();
  await expect(page).toHaveURL(/\/custom\/roll$/);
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
