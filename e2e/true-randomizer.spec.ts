import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { Item, Loadout } from '../src/lib/types';
import { downloadJson } from './helpers';

const items = JSON.parse(readFileSync('src/lib/seed-items.json', 'utf8')) as Item[];
const item = (id: string) => items.find((entry) => entry.id === id)!;

for (const [weaponCount, draw] of [
  [1, 0.75],
  [2, 0],
] as const)
  test(`True Randomizer sits below the paid kits and rolls a complete ${weaponCount}-weapon loadout`, async ({
    page,
  }) => {
    await page.clock.install({ time: new Date('2026-12-19T12:00:00Z') });
    await page.clock.pauseAt(new Date('2026-12-19T12:01:00Z'));
    await page.addInitScript((value) => {
      Math.random = () => value;
    }, draw);
    await page.goto('/');
    const banner = page.locator('.kit-section + .true-randomizer-banner');
    await expect(
      banner.getByRole('heading', { name: 'True Randomizer', exact: true }),
    ).toBeVisible();
    await banner.getByRole('link', { name: 'Roll a true randomizer' }).click();
    await expect(page).toHaveURL(/\/true-randomizer$/);
    await expect(
      page.getByRole('button', { name: 'Roll a true randomizer', exact: true }),
    ).toHaveCount(0);
    const reveal = page.getByRole('region', { name: 'Kit reveal', exact: true });
    const wheels = reveal.locator('.parallel-wheel');
    const wheelCount = 7 + weaponCount;
    await expect
      .poll(async () => {
        await page.clock.runFor(50);
        return wheels.count();
      })
      .toBe(wheelCount);
    const animations = await wheels.locator('.case-strip').evaluateAll((strips) =>
      strips.map((strip) => ({
        duration: getComputedStyle(strip).animationDuration,
        delay: getComputedStyle(strip).animationDelay,
      })),
    );
    expect(animations.map((animation) => animation.duration)).toEqual(Array(wheelCount).fill('5s'));
    expect(animations.map((animation) => animation.delay)).toEqual(
      Array.from({ length: wheelCount }, (_, index) => `${index * 0.5}s`),
    );
    const winners = await reveal.locator('.wheel-card[data-winner=true]>span').allTextContents();
    await page.clock.runFor(5000 + (wheelCount - 1) * 500 + 500);
    await expect(reveal).toHaveCount(0);
    await expect(
      page.getByLabel('Your true randomizer loadout is ready', { exact: true }),
    ).toBeFocused();
    await expect(page.locator('.equipment-status')).toContainText('TRUE RANDOMIZER');
    const { data, name } = (await downloadJson(page, 'Export result JSON')) as {
      data: Loadout;
      name: string;
    };
    expect(name).toBe('True Randomizer');
    expect(data.mode).toBe('true-randomizer');
    const weapons = data.entries.filter((entry) => item(entry.itemId).category === 'weapon');
    expect(weapons).toHaveLength(weaponCount);
    for (const entry of weapons) {
      expect(entry.itemId).not.toBe('hullcracker');
      expect(entry.level).toBeGreaterThanOrEqual(1);
      expect(entry.level).toBeLessThanOrEqual(4);
    }
    await expect(page.locator('.extra-weapon')).toHaveCount(weaponCount - 1);
    if (weaponCount === 2) {
      await expect(page.locator('.extra-weapon')).toContainText(item(weapons[1].itemId).name);
      const cards = await page.locator('.weapon-slot').evaluateAll((elements) =>
        elements.map((element) => {
          const card = element.getBoundingClientRect();
          const art = element.querySelector('.large')!.getBoundingClientRect();
          return {
            x: card.x,
            y: card.y,
            width: card.width,
            artHeight: art.height,
            artOffset: art.x - card.x,
            attachmentHeights: Array.from(
              element.querySelectorAll('.weapon-attachment .item-image'),
              (image) => image.getBoundingClientRect().height,
            ),
          };
        }),
      );
      expect(cards[1].x).toBe(cards[0].x);
      expect(cards[1].width).toBe(cards[0].width);
      expect(cards[1].y).toBeGreaterThan(cards[0].y);
      expect(cards[1].artHeight).toBe(cards[0].artHeight);
      expect(cards[1].artOffset).toBe(cards[0].artOffset);
      expect(
        [...cards[0].attachmentHeights, ...cards[1].attachmentHeights].every(
          (height) => height === 44,
        ),
      ).toBe(true);
    }
    const defaults = data.reveals!.filter((selection) => selection.isDefault);
    expect(defaults.map((selection) => selection.itemId).sort()).toEqual([
      'bandage',
      'herbal-bandage',
      'shield-recharger',
    ]);
    for (const selection of defaults) {
      expect(selection.quantity).toBeGreaterThanOrEqual(
        selection.itemId === 'herbal-bandage' ? 1 : 3,
      );
      expect(selection.quantity).toBeLessThanOrEqual(5);
    }
    const visible = data.reveals!.filter(
      (selection) =>
        !selection.isDefault &&
        selection.kind !== 'attachment' &&
        item(selection.itemId!).category !== 'ammo',
    );
    expect(winners).toEqual(visible.map((selection) => item(selection.itemId!).name));
    expect(data.entries.some((entry) => /fruit|wine|juice/.test(entry.itemId))).toBe(false);
    const ammo = data.entries.filter((entry) => item(entry.itemId).category === 'ammo');
    expect(ammo).toHaveLength(new Set(weapons.map((entry) => item(entry.itemId).ammoType)).size);
    for (const entry of ammo) {
      const count = weapons.filter(
        (weapon) => item(weapon.itemId).ammoType === item(entry.itemId).ammoType,
      ).length;
      expect(entry.quantity).toBe(item(entry.itemId).stackSize * 2 * count);
    }
    await expect(page.locator('.loadout-warnings')).toHaveCount(0);
  });

test('True Randomizer spins despite reduced motion on mobile and reports an empty weapon pool', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/true-randomizer');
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
    page.getByLabel('Your true randomizer loadout is ready', { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('region', { name: 'Kit reveal', exact: true })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await page.getByRole('button', { name: 'Reroll the entire loadout' }).click();
  await expect(
    page.getByLabel('Your true randomizer loadout is ready', { exact: true }),
  ).toBeVisible();
  await page.route('**/api/catalog', async (route) => {
    const response = await route.fetch();
    const data = await response.json();
    await route.fulfill({
      json: {
        ...data,
        items: items.filter((entry) => entry.category !== 'weapon'),
        source: 'test-fixture',
        stale: false,
      },
    });
  });
  await page.reload();
  await expect(page.getByText('Cached catalog', { exact: true })).toBeVisible();
  await expect(page.locator('.roll-main').getByRole('alert')).toBeVisible();
  await expect(page.locator('.equipment')).toHaveCount(0);
  await page.getByRole('button', { name: 'Try again', exact: true }).click();
  await expect(page.locator('.roll-main').getByRole('alert')).toBeVisible();
});
