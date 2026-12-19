import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import type { Item, Loadout } from '../src/lib/types';
import { downloadJson } from './helpers';
const items = JSON.parse(readFileSync('src/lib/seed-items.json', 'utf8')) as Item[];
const kits = {
  green: { name: 'Uncommon Kit', rollLabel: 'Roll an uncommon kit', price: '20,000 Coins' },
  blue: { name: 'Rare Kit', rollLabel: 'Roll a rare kit', price: '35,000 Coins' },
  pink: { name: 'Epic Kit', rollLabel: 'Roll an epic kit', price: '50,000 Coins' },
};

test('homepage contains the three kit cards and only custom randomizers', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^Welcome to\s*Arc Randoms\.?$/);
  await expect(page.locator('.kit-card:visible h3')).toHaveText([
    'Uncommon Kit',
    'Rare Kit',
    'Epic Kit',
  ]);
  for (const tier of ['green', 'blue', 'pink'] as const) {
    await expect(
      page.locator('.kit-grid:visible').getByRole('link', { name: kits[tier].rollLabel }),
    ).toHaveAttribute('href', `/kits/${tier}`);
    const price = page.locator(`.kit-card.tier-${tier}:visible .kit-price`);
    await expect(price).toHaveText(kits[tier].price);
    await expect(price.locator('img')).toHaveAttribute('src', '/brand/coins.png');
    await expect
      .poll(() =>
        price
          .locator('img')
          .evaluate(
            (image) =>
              image instanceof HTMLImageElement && image.complete && image.naturalWidth > 0,
          ),
      )
      .toBe(true);
  }
  await expect(
    page.getByRole('heading', { name: 'Custom Randomizers', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText(
      /100% FREE|NO GAME CONNECTION|LET CHANCE CALL THE SHOTS|A DIFFERENT KIND|Custom Loadouts|My Loadouts/i,
    ),
  ).toHaveCount(0);
  await expect(
    page.getByRole('navigation').getByRole('link', { name: 'My Randomizers' }),
  ).toHaveAttribute('href', '/my-randomizers');
  await mkdir('.screenshots', { recursive: true });
  await page.screenshot({ path: '.screenshots/home-desktop.png', fullPage: true });
});
for (const [index, tier] of (['green', 'blue', 'pink'] as const).entries())
  test(`guest ${tier} kit has exact defaults and ammo`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await page
      .locator('.kit-grid:visible')
      .getByRole('link', { name: kits[tier].rollLabel })
      .click();
    await expect(page.getByRole('heading', { level: 1 })).toContainText(kits[tier].name);
    await expect(page).toHaveTitle(`${kits[tier].name} Randomizer | Arc Randoms`);
    await expect(page.locator('.kit-page-heading .kit-price')).toHaveText(kits[tier].price);
    await expect(page.getByRole('button', { name: kits[tier].rollLabel, exact: true })).toHaveCount(
      0,
    );
    await expect(page.getByLabel('Your complete kit is ready', { exact: true })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Kit reveal', exact: true })).toHaveCount(0);
    const { data, name } = (await downloadJson(page, 'Export kit JSON')) as {
      data: Loadout;
      name: string;
    };
    expect(name).toBe(kits[tier].name);
    await expect(page.locator('.equipment-status')).toContainText(kits[tier].name.toUpperCase());
    await expect(page.locator('.total-value .coin-icon')).toHaveAttribute(
      'src',
      '/brand/coins.png',
    );
    const weapons = data.entries.filter(
      (entry) => items.find((item) => item.id === entry.itemId)?.category === 'weapon',
    );
    expect(weapons).toHaveLength(1);
    expect(weapons[0]).toMatchObject({ quantity: 1, level: 1 });
    expect(weapons[0].itemId).not.toBe('hullcracker');
    if (tier === 'blue') expect(weapons[0].itemId).not.toBe('rascal');
    const rarity = items.find((item) => item.id === weapons[0].itemId)!.rarity;
    expect(rarity).toBe(tier);
    const augment = data.entries.find(
      (entry) => items.find((item) => item.id === entry.itemId)?.category === 'augment',
    )!;
    expect(items.find((item) => item.id === augment.itemId)!.rarity).toBe(tier);
    if (tier === 'pink') {
      const shield = data.entries.find(
        (entry) => items.find((item) => item.id === entry.itemId)?.category === 'shield',
      )!;
      const lightOnly = items
        .find((item) => item.id === augment.itemId)!
        .compatibleShields!.every((shieldClass) => shieldClass === 'light');
      expect(items.find((item) => item.id === shield.itemId)!.shieldClass === 'light').toBe(
        lightOnly,
      );
    }
    const quantity = (id: string) =>
      data.entries
        .filter((entry) => entry.itemId === id)
        .reduce((sum, entry) => sum + entry.quantity, 0);
    expect(quantity('bandage')).toBe(tier === 'pink' ? 5 : 3);
    expect(quantity('shield-recharger')).toBe({ green: 2, blue: 4, pink: 5 }[tier]);
    if (tier === 'blue') {
      expect(quantity('herbal-bandage')).toBeGreaterThanOrEqual(2);
      expect(quantity('herbal-bandage')).toBeLessThanOrEqual(6);
    }
    if (tier === 'pink') {
      expect(quantity('herbal-bandage')).toBeGreaterThanOrEqual(3);
      expect(quantity('herbal-bandage')).toBeLessThanOrEqual(14);
      expect(quantity('wolfpack')).toBe(0);
    }
    for (const entry of data.entries) {
      const item = items.find((item) => item.id === entry.itemId)!;
      if (item.category === 'ammo') expect(entry.quantity).toBe(item.stackSize * (index + 1));
      if (tier === 'pink' && item.stackSize === 1)
        expect(
          data.entries
            .filter((other) => other.itemId === entry.itemId)
            .reduce((sum, other) => sum + other.quantity, 0),
        ).toBe(1);
    }
    expect(quantity('vita-shot')).toBeLessThanOrEqual(1);
    expect(data.entries.some((entry) => /fruit|wine|juice/.test(entry.itemId))).toBe(false);
    expect(await page.locator('.save-panel').count()).toBe(0);
  });
test('guest can configure and persist a custom randomizer, with no builder or novelty choices', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/custom');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Custom Randomizers.');
  await expect(page.getByRole('button', { name: 'Build a Loadout', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Start with a full kit', exact: true }).click();
  await expect(page.locator('.preset-slot')).toHaveCount(7);
  await expect(page.locator('.workbench-preview')).toHaveCount(0);
  await page.getByRole('button', { name: 'Create randomizer', exact: true }).click();
  await expect(page).toHaveURL(/\/custom\/roll$/);
  await expect(page.getByRole('region', { name: 'Loadout equipment', exact: true })).toBeVisible();
  const result = await downloadJson(page, 'Export result JSON');
  expect(result.entries).toHaveLength(7);
  const rules = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('arc-randomizer-draft') ?? 'null'),
  );
  expect(rules.slots).toHaveLength(7);
  expect(
    rules.slots
      .flatMap((slot: { pool: string[] }) => slot.pool)
      .some((id: string) => /hullcracker|fruit-mix|agave|guitar|wine/.test(id)),
  ).toBe(false);
  await page.reload();
  await expect(page.getByRole('region', { name: 'Loadout equipment', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Edit randomizer', exact: true }).click();
  await expect(page).toHaveURL(/\/custom$/);
  await expect(page.locator('.preset-slot')).toHaveCount(7);
  await page.locator('.slot-expand').first().click();
  await page.getByRole('button', { name: 'Clear all', exact: true }).click();
  await page.getByRole('button', { name: 'Create randomizer', exact: true }).click();
  await expect(page.locator('.error-banner[role=alert]')).toContainText(/empty|no eligible/);
});
test('unconfigured sign in keeps guest randomization accessible and legacy library redirects', async ({
  page,
  request,
}) => {
  await page.goto('/signin');
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeDisabled();
  await expect(
    page.getByRole('status').filter({ hasText: 'All randomization features' }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Continue as a guest' }).click();
  await expect(page).toHaveURL(/\/custom$/);
  expect((await request.get('/api/saved')).status()).toBe(401);
  await page.goto('/loadouts');
  await expect(page).toHaveURL(/\/my-randomizers$/);
});
test('mobile home, staggered wheels, and custom randomizer fit the viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.locator('.kit-card:visible')).toHaveCount(3);
  const cards = await page
    .locator('.kit-card:visible')
    .evaluateAll((cards) => cards.map((card) => card.getBoundingClientRect().y));
  expect(cards[1]).toBeGreaterThan(cards[0]);
  expect(cards[2]).toBeGreaterThan(cards[1]);
  await page.screenshot({ path: '.screenshots/home-mobile.png', fullPage: true });
  await page.getByRole('button', { name: 'Open navigation' }).click();
  const custom = page.getByRole('navigation').getByRole('link', { name: 'Custom Randomizers' });
  await custom.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/custom$/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await page.goto('/kits/blue');
  await expect(page.locator('.parallel-wheel')).toHaveCount(7);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await page.getByRole('button', { name: 'Skip reveal' }).click();
  await expect(page.getByLabel('Your complete kit is ready', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});
