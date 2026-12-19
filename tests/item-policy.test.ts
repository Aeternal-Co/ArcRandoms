import { describe, it, expect } from 'vitest';
import { CATALOG, KIT_DEFINITIONS, isRandomItemEligible } from '../src/lib/catalog';
import { generateCustom, generatePaidKit } from '../src/lib/engine';
import { getVisibleReveals } from '../src/lib/reveal';

describe('standard equipment and unanimated defaults', () => {
  it('excludes novelty items from paid pools and custom eligible items', () => {
    for (const id of ['fruit-mix', 'agave-juice', 'acoustic-guitar', 'banjo', 'camera'])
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
      expect(visible.some((selection) => selection.label === 'Grenade')).toBe(true);
      expect(visible.some((selection) => selection.label === 'Medical supplies')).toBe(true);
      expect(visible.map((selection) => selection.id)).not.toEqual(
        expect.arrayContaining(defaults.map((selection) => selection.id)),
      );
    },
  );
});
