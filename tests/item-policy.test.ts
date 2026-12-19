import { describe, it, expect } from 'vitest';
import { CATALOG, KIT_DEFINITIONS, isRandomItemEligible } from '../src/lib/catalog';
import { generateCustom, generatePaidKit } from '../src/lib/engine';
import { reviewedPreset } from '../src/lib/custom-randomizer';
import { getVisibleReveals } from '../src/lib/reveal';
import { validateCatalogReferences } from '../src/lib/validation';
import type { PresetSlot } from '../src/lib/types';

describe('standard equipment and unanimated defaults', () => {
  it('shows an extra Herbal Bandage roll separately from the Epic default herbals', () => {
    const definitions = structuredClone(KIT_DEFINITIONS);
    const poolIndex = definitions.pink.pools.findIndex(
      (pool) => pool.category === 'medical' && !pool.isDefault,
    );
    definitions.pink.pools[poolIndex].itemIds = ['herbal-bandage'];
    const result = generatePaidKit('pink', CATALOG, definitions);
    const visible = getVisibleReveals(result, CATALOG);
    expect(visible.find((reveal) => reveal.id === `pool-${poolIndex}`)).toMatchObject({
      itemId: 'herbal-bandage',
      isDefault: false,
    });
    expect(visible.some((reveal) => reveal.isDefault)).toBe(false);
    expect(
      visible.some((reveal) => ['bandage', 'shield-recharger'].includes(reveal.itemId ?? '')),
    ).toBe(false);
    const herbalReveals = result.reveals!.filter((reveal) => reveal.itemId === 'herbal-bandage');
    expect(herbalReveals.length).toBeGreaterThanOrEqual(2);
    expect(herbalReveals.length).toBeLessThanOrEqual(4);
    expect(herbalReveals.filter((reveal) => reveal.isDefault)).toHaveLength(1);
  });
  it('excludes novelty items from paid pools and custom eligible items', () => {
    for (const id of [
      'fruit-mix',
      'agave-juice',
      'acoustic-guitar',
      'banjo',
      'camera',
      'emperor-beacon',
    ])
      expect(isRandomItemEligible(CATALOG.find((item) => item.id === id)!)).toBe(false);
    for (const kit of Object.values(KIT_DEFINITIONS))
      for (const pool of kit.pools)
        expect(
          pool.itemIds.every((id) => isRandomItemEligible(CATALOG.find((item) => item.id === id)!)),
        ).toBe(true);
    expect(() =>
      generateCustom({
        slots: [
          {
            id: 'food',
            category: 'medical',
            pool: ['fruit-mix', 'agave-juice'],
            min: 1,
            max: 1,
            optional: false,
          },
        ],
      }),
    ).toThrow(/no eligible/);
  });
  it.each(['green', 'blue', 'pink'] as const)(
    'excludes Emperor Beacon from %s kits even with cached or overridden supply pools',
    (tier) => {
      const definitions = structuredClone(KIT_DEFINITIONS);
      for (const pool of definitions[tier].pools) {
        if (pool.category !== 'utility' && pool.category !== 'random') continue;
        pool.itemIds = ['emperor-beacon', 'door-blocker'];
        pool.itemWeights = { 'emperor-beacon': 1_000_000, 'door-blocker': 1 };
        pool.min = pool.max = 1;
      }
      const result = generatePaidKit(tier, CATALOG, definitions, () => 0);
      expect(result.entries.some((entry) => entry.itemId === 'emperor-beacon')).toBe(false);
      for (const reveal of result.reveals!)
        expect(reveal.eligibleItemIds).not.toContain('emperor-beacon');
    },
  );
  it('removes Emperor Beacon from existing custom rules and rejects fixed selections', () => {
    const slot: PresetSlot = {
      id: 'utility',
      category: 'utility',
      pool: ['emperor-beacon', 'door-blocker'],
      min: 1,
      max: 1,
      optional: false,
    };
    const result = generateCustom({ slots: [slot] }, CATALOG, () => 0);
    expect(result.entries).toEqual([{ itemId: 'door-blocker', quantity: 1 }]);
    expect(result.reveals![0].eligibleItemIds).toEqual(['door-blocker']);
    const fixed = { slots: [{ ...slot, fixedItemId: 'emperor-beacon' }] };
    expect(() => generateCustom(fixed)).toThrow(/no eligible items/);
    expect(() => validateCatalogReferences('preset', fixed)).toThrow(/excluded/);
    expect(reviewedPreset(fixed).slots[0]).toMatchObject({
      pool: ['door-blocker'],
      fixedItemId: undefined,
    });
    expect(() => generateCustom({ slots: [{ ...slot, pool: ['emperor-beacon'] }] })).toThrow(
      /no eligible items/,
    );
  });
  it.each(['green', 'blue', 'pink'] as const)(
    'keeps %s default medical items out of visual wheels',
    (tier) => {
      const result = generatePaidKit(tier);
      const defaults = result.reveals!.filter((selection) => selection.isDefault);
      expect(defaults.map((selection) => selection.itemId)).toContain('bandage');
      if (tier !== 'pink')
        expect(defaults.map((selection) => selection.itemId)).toContain('shield-recharger');
      const visible = getVisibleReveals(result, CATALOG);
      expect(
        visible.every((selection) => selection.kind !== 'attachment' && !selection.isDefault),
      ).toBe(true);
      expect(visible.some((selection) => selection.label === 'Utility')).toBe(true);
      const grenadeIndex = KIT_DEFINITIONS[tier].pools.findIndex(
        (pool) => pool.category === 'grenade',
      );
      expect(visible.some((selection) => selection.id === `pool-${grenadeIndex}`)).toBe(true);
      expect(visible.some((selection) => selection.label === 'Medical supplies')).toBe(true);
      expect(visible.map((selection) => selection.id)).not.toEqual(
        expect.arrayContaining(defaults.map((selection) => selection.id)),
      );
    },
  );
});
