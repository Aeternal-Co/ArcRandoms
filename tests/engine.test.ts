import { describe, expect, it } from 'vitest';
import {
  CATALOG,
  KIT_DEFINITIONS,
  getItem,
  isPaidPoolItemEligible,
  isRandomWeaponEligible,
  paidItemWeights,
} from '../src/lib/catalog';
import {
  analyzeLoadout,
  EngineError,
  generateCustom,
  generatePaidKit,
  rollPaidAttachments,
} from '../src/lib/engine';
import { getVisibleReveals } from '../src/lib/reveal';
import type { AttachmentPolicy, Item, KitTier, Loadout, RandomizerPreset } from '../src/lib/types';

function seeded(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let value = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}
const lookup = (id: string) => getItem(id)!;
const category = (loadout: Loadout, name: Item['category']) =>
  loadout.entries.filter((entry) => lookup(entry.itemId).category === name);
function paidSelections(loadout: Loadout, category: Item['category'] | 'random') {
  return KIT_DEFINITIONS[loadout.tier!].pools.flatMap((pool, index) => {
    const reveal = loadout.reveals!.find((entry) => entry.id === `pool-${index}`);
    return pool.category === category && reveal ? [reveal] : [];
  });
}
function draws(...values: number[]) {
  let index = 0;
  return () => values[index++] ?? 0;
}

describe.each<KitTier>(['green', 'blue', 'pink'])('%s paid kits', (tier) => {
  it('always produces exactly one level-one weapon and an augment matching the kit rarity', () => {
    for (let seed = 1; seed <= 120; seed++) {
      const result = generatePaidKit(tier, CATALOG, KIT_DEFINITIONS, seeded(seed));
      const weapons = category(result, 'weapon');
      const augments = category(result, 'augment');
      expect(weapons).toHaveLength(1);
      expect(weapons[0].quantity).toBe(1);
      expect(weapons[0].level).toBe(1);
      const hardpoints = new Set<string>();
      const cap = { green: 0, blue: 1, pink: 2 }[tier];
      for (const id of weapons[0].attachments ?? []) {
        const attachment = lookup(id);
        expect(
          ['common', 'green', 'blue', 'pink', 'legendary'].indexOf(attachment.rarity),
        ).toBeLessThanOrEqual(cap);
        expect(attachment.compatibleWeapons).toContain(weapons[0].itemId);
        expect(hardpoints.has(attachment.attachmentSlot!)).toBe(false);
        hardpoints.add(attachment.attachmentSlot!);
      }
      expect(weapons[0].itemId).not.toBe('hullcracker');
      if (tier === 'blue') expect(weapons[0].itemId).not.toBe('rascal');
      expect(lookup(weapons[0].itemId).rarity).toBe(tier);
      expect(augments).toHaveLength(1);
      expect(augments[0].quantity).toBe(1);
      expect(lookup(augments[0].itemId).rarity).toBe(tier);
    }
  });

  it('respects shield compatibility, ammo type, physical stack allocation, weight and capacity', () => {
    for (let seed = 1; seed <= 120; seed++) {
      const result = generatePaidKit(tier, CATALOG, KIT_DEFINITIONS, seeded(seed * 17));
      const augment = lookup(category(result, 'augment')[0].itemId);
      const shield = lookup(category(result, 'shield')[0].itemId);
      const weapon = lookup(category(result, 'weapon')[0].itemId);
      const ammunition = category(result, 'ammo');
      expect(augment.compatibleShields).toContain(shield.shieldClass);
      if (tier === 'green') expect(shield.shieldClass).toBe('light');
      if (tier === 'pink') {
        const lightOnly = augment.compatibleShields!.every(
          (shieldClass) => shieldClass === 'light',
        );
        expect(shield.shieldClass === 'light').toBe(lightOnly);
      }
      expect(['light', 'medium', 'heavy']).toContain(shield.shieldClass);
      expect(ammunition.length).toBeGreaterThan(0);
      expect(ammunition.every((entry) => lookup(entry.itemId).ammoType === weapon.ammoType)).toBe(
        true,
      );
      expect(category(result, 'medical').length).toBeGreaterThanOrEqual(2);
      expect(category(result, 'grenade').length).toBeGreaterThan(0);
      expect(paidSelections(result, 'utility')).toHaveLength(1);
      const analysis = analyzeLoadout(result);
      expect(analysis.warnings).toEqual([]);
      expect(analysis.slotsUsed).toBeLessThanOrEqual(analysis.capacity);
      expect(analysis.weight).toBeLessThanOrEqual(analysis.weightCapacity);
      const supplies = new Map<string, number>();
      for (const entry of result.entries)
        if (!['weapon', 'augment', 'shield'].includes(lookup(entry.itemId).category))
          supplies.set(entry.itemId, (supplies.get(entry.itemId) ?? 0) + entry.quantity);
      const actualStacks = [...supplies].reduce(
        (sum, [id, quantity]) => sum + Math.ceil(quantity / lookup(id).stackSize),
        0,
      );
      expect(analysis.slotsUsed).toBe(actualStacks);
      if (tier === 'green')
        expect(result.entries.some((entry) => entry.itemId === 'bandage')).toBe(true);
    }
  });

  it('does not change a prior result or mutate its configuration', () => {
    const definitions = structuredClone(KIT_DEFINITIONS);
    const first = generatePaidKit(tier, CATALOG, definitions, seeded(3));
    const frozen = structuredClone(first);
    generatePaidKit(tier, CATALOG, definitions, seeded(55));
    expect(first).toEqual(frozen);
    expect(definitions).toEqual(KIT_DEFINITIONS);
  });

  it('keeps the exact default medical totals, additional supply ceilings and ammunition stacks', () => {
    const amount = (result: Loadout, id: string) =>
      result.entries
        .filter((entry) => entry.itemId === id)
        .reduce((sum, entry) => sum + entry.quantity, 0);
    for (let seed = 1; seed <= 180; seed++) {
      const result = generatePaidKit(tier, CATALOG, KIT_DEFINITIONS, seeded(seed * 61));
      const stacks = { green: 1, blue: 2, pink: 3 }[tier];
      const ammo = category(result, 'ammo');
      expect(ammo).toHaveLength(1);
      expect(ammo[0].quantity).toBe(lookup(ammo[0].itemId).stackSize * stacks);
      expect(amount(result, 'bandage')).toBe(tier === 'pink' ? 5 : 3);
      expect(amount(result, 'shield-recharger')).toBe({ green: 2, blue: 4, pink: 5 }[tier]);
      if (tier === 'blue') {
        expect(
          paidSelections(result, 'medical').find(
            (reveal) => reveal.isDefault && reveal.itemId === 'herbal-bandage',
          )?.quantity,
        ).toBe(2);
        expect(amount(result, 'herbal-bandage')).toBeGreaterThanOrEqual(2);
        expect(amount(result, 'herbal-bandage')).toBeLessThanOrEqual(6);
      }
      if (tier !== 'green') expect(amount(result, 'vita-shot')).toBeLessThanOrEqual(1);
      if (tier === 'pink') {
        const defaultHerbals = paidSelections(result, 'medical').find(
          (reveal) => reveal.isDefault && reveal.itemId === 'herbal-bandage',
        )!;
        expect(defaultHerbals.quantity).toBeGreaterThanOrEqual(3);
        expect(defaultHerbals.quantity).toBeLessThanOrEqual(5);
        expect(amount(result, 'herbal-bandage')).toBeGreaterThanOrEqual(defaultHerbals.quantity);
        expect(amount(result, 'herbal-bandage')).toBeLessThanOrEqual(defaultHerbals.quantity + 9);
        expect(amount(result, 'wolfpack')).toBe(0);
        expect(amount(result, 'vita-shot')).toBeLessThanOrEqual(1);
        for (const entry of result.entries.filter((entry) => lookup(entry.itemId).stackSize === 1))
          expect(amount(result, entry.itemId)).toBe(1);
      }
      const extraHealing = paidSelections(result, 'medical')
        .filter((entry) => !entry.isDefault)
        .reduce((sum, entry) => sum + entry.quantity, 0);
      expect(extraHealing).toBeGreaterThanOrEqual(1);
      expect(extraHealing).toBeLessThanOrEqual(stacks);
      for (const name of ['utility', 'grenade'] as const) {
        const entries = paidSelections(result, name);
        expect(entries).toHaveLength(1);
        const entry = entries[0];
        const range =
          entry.itemId === 'light-impact-grenade'
            ? { min: 3, max: 5 }
            : entry.itemId === 'adrenaline-shot'
              ? { min: 2, max: 4 }
              : { min: 1, max: stacks };
        expect(entry.quantity).toBeGreaterThanOrEqual(range.min);
        expect(entry.quantity).toBeLessThanOrEqual(range.max);
      }
    }
  });

  it('resolves one reveal per pool and documented hardpoint, including defaults and NONE', () => {
    const result = generatePaidKit(tier, CATALOG, KIT_DEFINITIONS, seeded(45));
    const reveals = result.reveals!;
    const itemReveals = reveals.filter((reveal) => reveal.kind === 'item');
    const attachmentReveals = reveals.filter((reveal) => reveal.kind === 'attachment');
    expect(itemReveals).toHaveLength(KIT_DEFINITIONS[tier].pools.length);
    expect(new Set(reveals.map((reveal) => reveal.id)).size).toBe(reveals.length);
    expect(attachmentReveals).toHaveLength(
      lookup(category(result, 'weapon')[0].itemId).attachmentSlots?.length ?? 0,
    );
    for (const reveal of itemReveals) {
      expect(reveal.eligibleItemIds).toContain(reveal.itemId);
      expect(
        result.entries.some(
          (entry) => entry.itemId === reveal.itemId && entry.quantity === reveal.quantity,
        ),
      ).toBe(true);
    }
    const bandage = itemReveals.find((reveal) => reveal.itemId === 'bandage')!;
    expect(bandage.fixed).toBe(true);
    expect(bandage.quantity).toBe(tier === 'pink' ? 5 : 3);
    for (const reveal of attachmentReveals) {
      expect(reveal.weaponId).toBe(category(result, 'weapon')[0].itemId);
      expect(reveal.quantity).toBe(reveal.itemId ? 1 : 0);
      if (reveal.itemId) expect(category(result, 'weapon')[0].attachments).toContain(reveal.itemId);
    }
  });
});

describe('paid-kit supply inheritance, equipment restrictions and item weights', () => {
  it.each([
    ['blue', 'green'],
    ['pink', 'blue'],
  ] as const)('%s inherits usable supplies from %s category pools', (tier, previous) => {
    for (const source of KIT_DEFINITIONS[previous].pools.filter(
      (pool) =>
        !pool.isDefault && ['medical', 'grenade', 'utility', 'ammo'].includes(pool.category),
    )) {
      const target = KIT_DEFINITIONS[tier].pools.find(
        (pool) => !pool.isDefault && pool.category === source.category,
      )!;
      const inherited = source.itemIds.filter((id) =>
        isPaidPoolItemEligible(lookup(id), source.category, tier),
      );
      expect(target.itemIds).toEqual(expect.arrayContaining(inherited));
    }
    expect(
      KIT_DEFINITIONS[tier].pools.find((pool) => pool.category === 'medical' && !pool.isDefault)!
        .itemIds,
    ).not.toContain('bandage');
    expect(
      KIT_DEFINITIONS[tier].pools.find((pool) => pool.category === 'medical' && !pool.isDefault)!
        .itemIds,
    ).not.toContain('shield-recharger');
  });

  it.each([
    ['blue', 'weapon', 'burletta'],
    ['blue', 'augment', 'looting-mk1'],
    ['pink', 'weapon', 'burletta'],
    ['pink', 'augment', 'looting-mk1'],
    ['pink', 'weapon', 'anvil'],
    ['pink', 'augment', 'combat-mk2'],
  ] as const)(
    'filters %s %s overrides containing %s and fails if nothing eligible remains',
    (tier, categoryName, id) => {
      const definitions = structuredClone(KIT_DEFINITIONS);
      const pool = definitions[tier].pools.find((pool) => pool.category === categoryName)!;
      expect(pool.itemIds).not.toContain(id);
      pool.itemIds.unshift(id);
      pool.itemWeights = { ...pool.itemWeights, [id]: 1_000_000 };
      const result = generatePaidKit(tier, CATALOG, definitions, seeded(9));
      expect(category(result, categoryName).some((entry) => entry.itemId === id)).toBe(false);
      expect(
        result.reveals!.find(
          (reveal) =>
            reveal.label ===
            {
              weapon: 'Weapon',
              augment: 'Augment',
              shield: 'Shield',
            }[categoryName],
        )!.eligibleItemIds,
      ).not.toContain(id);
      expect(analyzeLoadout(result).warnings).toEqual([]);
      pool.itemIds = [id];
      expect(() => generatePaidKit(tier, CATALOG, definitions)).toThrow(/no eligible items/);
    },
  );

  it.each(
    CATALOG.filter((item) => item.category === 'augment' && item.rarity === 'pink').map(
      (item) => item.id,
    ),
  )('pairs Epic augment %s with light shields only if that augment requires them', (id) => {
    const definitions = structuredClone(KIT_DEFINITIONS);
    const augment = lookup(id);
    const lightOnly = augment.compatibleShields!.every((shieldClass) => shieldClass === 'light');
    const expectedClasses = lightOnly
      ? ['light']
      : augment.compatibleShields!.filter((shieldClass) => shieldClass !== 'light');
    const augmentPool = definitions.pink.pools.find((pool) => pool.category === 'augment')!;
    expect(augmentPool.itemIds).toContain(id);
    augmentPool.itemIds = [id];
    for (let seed = 1; seed <= 12; seed++) {
      const result = generatePaidKit('pink', CATALOG, definitions, seeded(seed));
      expect(category(result, 'augment')[0].itemId).toBe(id);
      const shield = lookup(category(result, 'shield')[0].itemId);
      expect(shield.shieldClass === 'light').toBe(lightOnly);
      expect(augment.compatibleShields).toContain(shield.shieldClass);
      const candidates = result.reveals!.find(
        (reveal) => reveal.label === 'Shield',
      )!.eligibleItemIds;
      expect(new Set(candidates.map((candidate) => lookup(candidate).shieldClass))).toEqual(
        new Set(expectedClasses),
      );
      expect(analyzeLoadout(result).warnings).toEqual([]);
    }
  });

  it.each([
    ['looting-mk3-cautious', 'medium-shield'],
    ['tactical-mk3-revival', 'heavy-shield'],
    ['combat-mk3-aggressive', 'light-shield'],
    ['tactical-mk3-healing', 'light-shield'],
  ])('rejects an Epic override pairing %s with only %s', (augmentId, shieldId) => {
    const definitions = structuredClone(KIT_DEFINITIONS);
    definitions.pink.pools.find((pool) => pool.category === 'augment')!.itemIds = [augmentId];
    definitions.pink.pools.find((pool) => pool.category === 'shield')!.itemIds = [shieldId];
    expect(() => generatePaidKit('pink', CATALOG, definitions, seeded(1))).toThrow(
      /No complete kit fits/,
    );
  });

  it('doubles blue grenade and gadget weights only for Epic supplies, including bonus slots', () => {
    const ids = ['heavy-fuze-grenade', 'zipline', 'shrapnel-grenade', 'sterilized-bandage'];
    const pink = paidItemWeights(ids, 'pink');
    const blue = paidItemWeights(ids, 'blue');
    expect(pink['heavy-fuze-grenade']).toBeCloseTo(1.7);
    expect(pink.zipline).toBeCloseTo(1.7);
    expect(pink['shrapnel-grenade']).toBeCloseTo(0.85 ** 2);
    expect(pink['sterilized-bandage']).toBeCloseTo(0.85);
    expect(blue['heavy-fuze-grenade']).toBe(1);
    expect(blue.zipline).toBe(1);
    for (const pool of KIT_DEFINITIONS.pink.pools.filter((pool) =>
      ['grenade', 'utility', 'random'].includes(pool.category),
    )) {
      const blueItem = pool.itemIds.find(
        (id) =>
          lookup(id).rarity === 'blue' && ['grenade', 'utility'].includes(lookup(id).category),
      )!;
      const greenItem = pool.itemIds.find((id) => lookup(id).rarity === 'green')!;
      expect(pool.itemWeights![blueItem] / pool.itemWeights![greenItem]).toBeCloseTo(2 / 0.85);
    }
    const definitions = structuredClone(KIT_DEFINITIONS);
    const pool = definitions.pink.pools.find((pool) => pool.category === 'grenade')!;
    pool.itemIds = ['heavy-fuze-grenade', 'shrapnel-grenade'];
    pool.min = pool.max = 1;
    const boundary = 1.7 / (1.7 + 0.85 ** 2);
    expect(
      paidSelections(
        generatePaidKit('pink', CATALOG, definitions, () => boundary - 0.000001),
        'grenade',
      )[0].itemId,
    ).toBe('heavy-fuze-grenade');
    expect(
      paidSelections(
        generatePaidKit('pink', CATALOG, definitions, () => boundary + 0.000001),
        'grenade',
      )[0].itemId,
    ).toBe('shrapnel-grenade');
  });

  it('allows every ordinary grenade in the Epic grenade slot while retaining the Wolfpack exclusion', () => {
    const pool = KIT_DEFINITIONS.pink.pools.find((pool) => pool.category === 'grenade')!;
    const expected = CATALOG.filter(
      (item) => item.category === 'grenade' && item.id !== 'wolfpack',
    ).map((item) => item.id);
    expect([...pool.itemIds].sort()).toEqual(expected.sort());
    for (const [index, id] of pool.itemIds.entries()) {
      const definitions = structuredClone(KIT_DEFINITIONS);
      definitions.pink.pools.find((pool) => pool.category === 'grenade')!.itemIds = [id];
      const result = generatePaidKit('pink', CATALOG, definitions, seeded(index + 1));
      expect(paidSelections(result, 'grenade')[0].itemId).toBe(id);
      expect(analyzeLoadout(result).warnings).toEqual([]);
    }
  });

  it('reduces each lower rarity step by fifteen percent and keeps Snap Hook at one percent', () => {
    const ids = ['bandage', 'herbal-bandage', 'sterilized-bandage', 'vita-spray'];
    const blue = paidItemWeights(ids, 'blue');
    const pink = paidItemWeights(ids, 'pink');
    expect(blue['sterilized-bandage']).toBe(1);
    expect(blue['herbal-bandage']).toBeCloseTo(0.85);
    expect(blue.bandage).toBeCloseTo(0.85 ** 2);
    expect(pink['herbal-bandage']).toBeCloseTo(blue['herbal-bandage'] * 0.85);
    expect(pink.bandage).toBeCloseTo(blue.bandage * 0.85);
    for (const tier of ['blue', 'pink'] as const) {
      for (const pool of KIT_DEFINITIONS[tier].pools.filter((pool) =>
        pool.itemIds.includes('snap-hook'),
      )) {
        const total = pool.itemIds.reduce((sum, id) => sum + (pool.itemWeights?.[id] ?? 1), 0);
        expect((pool.itemWeights?.['snap-hook'] ?? 1) / total).toBeCloseTo(0.01, 12);
      }
    }
  });

  it('uses configured equipment weights rather than uniformly ordering weapons', () => {
    const definitions = structuredClone(KIT_DEFINITIONS);
    const pool = definitions.blue.pools.find((pool) => pool.category === 'weapon')!;
    pool.itemIds = ['anvil', 'venator'];
    pool.itemWeights = { anvil: 0.85, venator: 1 };
    const boundary = 0.85 / 1.85;
    expect(
      category(
        generatePaidKit('blue', CATALOG, definitions, () => boundary - 0.000001),
        'weapon',
      )[0].itemId,
    ).toBe('anvil');
    expect(
      category(
        generatePaidKit('blue', CATALOG, definitions, () => boundary + 0.000001),
        'weapon',
      )[0].itemId,
    ).toBe('venator');
    pool.itemWeights = { anvil: 0, venator: 1 };
    const result = generatePaidKit('blue', CATALOG, definitions, seeded(1));
    expect(category(result, 'weapon')[0].itemId).toBe('venator');
    expect(result.reveals!.find((reveal) => reveal.label === 'Weapon')!.eligibleItemIds).toEqual([
      'venator',
    ]);
  });
});

describe('invalid paid-kit configuration', () => {
  it('rejects an invalid item-specific quantity range', () => {
    const definitions = structuredClone(KIT_DEFINITIONS);
    definitions.green.pools.find((pool) => pool.category === 'grenade')!.quantityRanges = {
      'light-impact-grenade': { min: 5, max: 3 },
    };
    expect(() => generatePaidKit('green', CATALOG, definitions)).toThrow(/per-item quantity range/);
  });
  it.each([
    { tier: 'pink' as const, id: 'hullcracker' },
    { tier: 'blue' as const, id: 'rascal' },
  ])(
    'excludes $id from $tier kits even when a cached pool explicitly includes it',
    ({ tier, id }) => {
      const definitions = structuredClone(KIT_DEFINITIONS);
      definitions[tier].pools.find((pool) => pool.category === 'weapon')!.itemIds = [id];
      expect(() => generatePaidKit(tier, CATALOG, definitions)).toThrow(/no eligible items/);
      expect(isRandomWeaponEligible(lookup(id))).toBe(id !== 'hullcracker');
    },
  );
  it('reports an empty rarity pool instead of returning a partial kit', () => {
    const definitions = structuredClone(KIT_DEFINITIONS);
    definitions.green.pools.find((pool) => pool.category === 'weapon')!.itemIds = [
      'ferro',
      'missing-item',
    ];
    expect(() => generatePaidKit('green', CATALOG, definitions)).toThrow(/no eligible items/i);
  });

  it('reports an incompatible shield pool', () => {
    const definitions = structuredClone(KIT_DEFINITIONS);
    definitions.green.pools.find((pool) => pool.category === 'shield')!.itemIds = ['heavy-shield'];
    expect(() => generatePaidKit('green', CATALOG, definitions, seeded(1))).toThrow(
      /No complete kit fits/,
    );
  });

  it('refuses an impossible capacity budget without dropping required supplies', () => {
    const catalog = CATALOG.map((item) =>
      item.category === 'augment' ? { ...item, capacity: 0 } : item,
    );
    expect(() => generatePaidKit('pink', catalog, KIT_DEFINITIONS, seeded(1))).toThrow(
      /No complete kit fits/,
    );
  });

  it('enforces a single weapon pool and level one even when the catalog supports upgrades', () => {
    const definitions = structuredClone(KIT_DEFINITIONS);
    definitions.blue.pools.find((pool) => pool.category === 'weapon')!.max = 2;
    expect(() => generatePaidKit('blue', CATALOG, definitions)).toThrow(/exactly one weapon/);
  });

  it('rejects missing ammunition or ammunition of a different type', () => {
    const definitions = structuredClone(KIT_DEFINITIONS);
    definitions.green.pools.find((pool) => pool.category === 'weapon')!.itemIds = ['il-toro'];
    definitions.green.pools.find((pool) => pool.category === 'ammo')!.itemIds = ['light-ammo'];
    expect(() => generatePaidKit('green', CATALOG, definitions)).toThrow(EngineError);
  });
});

describe('bonus random supply slots', () => {
  it.each<KitTier>(['green', 'blue', 'pink'])(
    'adds the required bonus wheels to %s kits with valid supply quantities',
    (tier) => {
      const count = { green: 0, blue: 1, pink: 2 }[tier];
      for (let seed = 1; seed <= 160; seed++) {
        const result = generatePaidKit(tier, CATALOG, KIT_DEFINITIONS, seeded(seed * 31));
        const bonus = paidSelections(result, 'random');
        expect(bonus).toHaveLength(count);
        const visible = getVisibleReveals(result, CATALOG);
        expect(visible).toHaveLength(6 + count);
        for (const selection of bonus) {
          expect(visible).toContainEqual(selection);
          const item = lookup(selection.itemId!);
          expect(['medical', 'grenade', 'utility']).toContain(item.category);
          expect(['bandage', 'shield-recharger', 'fruit-mix', 'agave-juice']).not.toContain(
            item.id,
          );
          const range =
            item.id === 'light-impact-grenade'
              ? { min: 3, max: 5 }
              : item.id === 'adrenaline-shot'
                ? { min: 2, max: 4 }
                : item.id === 'vita-shot' || item.stackSize === 1
                  ? { min: 1, max: 1 }
                  : { min: 1, max: tier === 'blue' ? 2 : 3 };
          expect(selection.quantity).toBeGreaterThanOrEqual(range.min);
          expect(selection.quantity).toBeLessThanOrEqual(range.max);
        }
        expect(
          result.entries
            .filter((entry) => entry.itemId === 'vita-shot')
            .reduce((sum, entry) => sum + entry.quantity, 0),
        ).toBeLessThanOrEqual(1);
        expect(analyzeLoadout(result).warnings).toEqual([]);
      }
    },
  );

  it.each(['blue', 'pink'] as const)(
    'can select every eligible combat supply across rarities in a %s bonus slot',
    (tier) => {
      const poolIndex = KIT_DEFINITIONS[tier].pools.findIndex((pool) => pool.category === 'random');
      const pool = KIT_DEFINITIONS[tier].pools[poolIndex];
      expect(pool.itemIds).toEqual(
        expect.arrayContaining([
          'herbal-bandage',
          'vita-shot',
          'vita-spray',
          'light-impact-grenade',
          'adrenaline-shot',
          'barricade-kit',
          'gas-mine',
          'jolt-mine',
          'deadline',
          'photoelectric-cloak',
          'snap-hook',
        ]),
      );
      const items = pool.itemIds.map(lookup);
      expect(new Set(items.map((item) => item.rarity))).toEqual(
        new Set(['common', 'green', 'blue', 'pink', 'legendary']),
      );
      expect(pool.itemWeights?.['snap-hook']).toBe(1);
      expect(pool.itemIds.reduce((sum, id) => sum + (pool.itemWeights?.[id] ?? 1), 0)).toBeCloseTo(
        100,
      );
      for (const [index, id] of pool.itemIds.entries()) {
        const definitions = structuredClone(KIT_DEFINITIONS);
        definitions[tier].pools[poolIndex].itemIds = [id];
        const result = generatePaidKit(tier, CATALOG, definitions, seeded(index + 91));
        expect(paidSelections(result, 'random')[0].itemId).toBe(id);
        expect(analyzeLoadout(result).warnings).toEqual([]);
      }
    },
  );

  it('keeps excluded/default items out of bonus pools even after a configuration override', () => {
    for (const id of [
      'bandage',
      'shield-recharger',
      'fruit-mix',
      'agave-juice',
      'acoustic-guitar',
      'hullcracker',
      'heavy-ammo',
      'compensator-i',
      'wolfpack',
    ]) {
      const definitions = structuredClone(KIT_DEFINITIONS);
      definitions.pink.pools.find((pool) => pool.category === 'random')!.itemIds = [id];
      expect(() => generatePaidKit('pink', CATALOG, definitions, seeded(2))).toThrow(
        /no eligible items/,
      );
    }
  });

  it('shares the Vita Shot cap between the medical and bonus slots', () => {
    const definitions = structuredClone(KIT_DEFINITIONS);
    definitions.pink.pools.find((pool) => pool.category === 'medical' && !pool.isDefault)!.itemIds =
      ['vita-shot'];
    for (const pool of definitions.pink.pools.filter((pool) => pool.category === 'random')) {
      pool.itemIds = ['vita-shot', 'sterilized-bandage'];
      pool.min = pool.max = 3;
    }
    const result = generatePaidKit('pink', CATALOG, definitions, seeded(2));
    expect(result.entries.filter((entry) => entry.itemId === 'vita-shot')).toEqual([
      { itemId: 'vita-shot', quantity: 1 },
    ]);
    expect(paidSelections(result, 'random')).toHaveLength(2);
    for (const reveal of paidSelections(result, 'random')) {
      expect(reveal.itemId).toBe('sterilized-bandage');
      expect(reveal.eligibleItemIds).not.toContain('vita-shot');
    }
  });

  it('does not duplicate a singleton item across Epic bonus slots', () => {
    const definitions = structuredClone(KIT_DEFINITIONS);
    const pools = definitions.pink.pools.filter((pool) => pool.category === 'random');
    pools[0].itemIds = ['photoelectric-cloak'];
    pools[1].itemIds = ['photoelectric-cloak', 'smoke-grenade'];
    const result = generatePaidKit('pink', CATALOG, definitions, seeded(2));
    expect(result.entries.filter((entry) => entry.itemId === 'photoelectric-cloak')).toEqual([
      { itemId: 'photoelectric-cloak', quantity: 1 },
    ]);
    expect(paidSelections(result, 'random')[1].itemId).toBe('smoke-grenade');
    expect(paidSelections(result, 'random')[1].eligibleItemIds).not.toContain(
      'photoelectric-cloak',
    );
  });
});

describe('paid-kit item-specific quantities', () => {
  it.each<KitTier>(['green', 'blue', 'pink'])(
    'rolls tier-appropriate mines and combat utilities in the %s utility slot',
    (tier) => {
      const expected = [
        'gas-mine',
        'pulse-mine',
        'adrenaline-shot',
        'barricade-kit',
        'door-blocker',
        'crash-mat',
        'noisemaker',
      ];
      if (tier !== 'green') expected.push('explosive-mine', 'jolt-mine', 'zipline');
      if (tier === 'pink') expected.push('deadline');
      const pool = KIT_DEFINITIONS[tier].pools.find((pool) => pool.category === 'utility')!;
      expect(pool.itemIds).toEqual(expect.arrayContaining(expected));
      if (tier === 'green') {
        expect(pool.itemIds).not.toContain('explosive-mine');
        expect(pool.itemIds).not.toContain('jolt-mine');
      }
      for (const id of expected) {
        const definitions = structuredClone(KIT_DEFINITIONS);
        definitions[tier].pools.find((pool) => pool.category === 'utility')!.itemIds = [id];
        const result = generatePaidKit(tier, CATALOG, definitions, seeded(7));
        expect(paidSelections(result, 'utility')[0].itemId).toBe(id);
        expect(result.entries.some((entry) => entry.itemId === id)).toBe(true);
        expect(analyzeLoadout(result).warnings).toEqual([]);
        if (id === 'adrenaline-shot') {
          expect(paidSelections(result, 'utility')[0].quantity).toBeGreaterThanOrEqual(2);
          expect(paidSelections(result, 'utility')[0].quantity).toBeLessThanOrEqual(4);
        }
      }
      expect(
        paidSelections(generatePaidKit(tier, CATALOG, KIT_DEFINITIONS, seeded(7)), 'utility')[0]
          .label,
      ).toBe('Utility');
    },
  );

  it('can roll additional Epic herbals and regular healing while preserving default supplies and the Vita Shot cap', () => {
    for (const id of [
      'herbal-bandage',
      'sterilized-bandage',
      'vita-shot',
      'vita-spray',
      'defibrillator',
      'surge-shield-recharger',
    ]) {
      const definitions = structuredClone(KIT_DEFINITIONS);
      const pool = definitions.pink.pools.find(
        (pool) => pool.category === 'medical' && !pool.isDefault,
      )!;
      expect(pool.itemIds).toContain(id);
      pool.itemIds = [id];
      pool.min = pool.max = 3;
      const result = generatePaidKit('pink', CATALOG, definitions, seeded(9));
      const healing = paidSelections(result, 'medical');
      const extra = healing.find((reveal) => !reveal.isDefault)!;
      expect(extra.itemId).toBe(id);
      expect(extra.quantity).toBe(['vita-shot', 'vita-spray'].includes(id) ? 1 : 3);
      expect(healing.find((entry) => entry.isDefault && entry.itemId === 'bandage')?.quantity).toBe(
        5,
      );
      expect(
        healing.find((entry) => entry.isDefault && entry.itemId === 'shield-recharger')?.quantity,
      ).toBe(5);
      expect(analyzeLoadout(result).warnings).toEqual([]);
    }
  });

  it('rejects Wolfpack in an overridden Epic pool while keeping it available to custom randomizers', () => {
    const definitions = structuredClone(KIT_DEFINITIONS);
    const pool = definitions.pink.pools.find((pool) => pool.category === 'grenade')!;
    expect(pool.itemIds).not.toContain('wolfpack');
    pool.itemIds = ['wolfpack'];
    expect(() => generatePaidKit('pink', CATALOG, definitions, seeded(7))).toThrow(
      /no eligible items/,
    );
    const custom = generateCustom({
      slots: [
        { id: 'grenade', category: 'grenade', pool: ['wolfpack'], min: 1, max: 1, optional: false },
      ],
    });
    expect(custom.entries).toEqual([{ itemId: 'wolfpack', quantity: 1 }]);
  });

  it('gives Snap Hook the last one percent of the Epic utility draw', () => {
    const pool = KIT_DEFINITIONS.pink.pools.find((pool) => pool.category === 'utility')!;
    expect(pool.itemIds.reduce((sum, id) => sum + (pool.itemWeights?.[id] ?? 1), 0)).toBe(100);
    expect(pool.itemWeights?.['snap-hook']).toBe(1);
    for (const [ticket, expected] of [
      [0, 'smoke-grenade'],
      [0.989999, 'deadline'],
      [0.99, 'snap-hook'],
      [0.999999, 'snap-hook'],
    ] as const) {
      const result = generatePaidKit('pink', CATALOG, KIT_DEFINITIONS, () => ticket);
      expect(paidSelections(result, 'utility')[0].itemId).toBe(expected);
      expect(analyzeLoadout(result).warnings).toEqual([]);
    }
  });

  it('excludes zero-weight supplies from results and visible eligible items', () => {
    const definitions = structuredClone(KIT_DEFINITIONS);
    definitions.pink.pools.find((pool) => pool.category === 'utility')!.itemWeights = {
      'snap-hook': 0,
    };
    for (let seed = 1; seed <= 30; seed++) {
      const selection = paidSelections(
        generatePaidKit('pink', CATALOG, definitions, seeded(seed)),
        'utility',
      )[0];
      expect(selection.itemId).not.toBe('snap-hook');
      expect(selection.eligibleItemIds).not.toContain('snap-hook');
    }
  });

  it.each([-1, NaN, Infinity])('rejects invalid supply weights (%s)', (weight) => {
    const definitions = structuredClone(KIT_DEFINITIONS);
    definitions.pink.pools.find((pool) => pool.category === 'utility')!.itemWeights = {
      'snap-hook': weight,
    };
    expect(() => generatePaidKit('pink', CATALOG, definitions)).toThrow(
      /weights must be non-negative finite/,
    );
  });

  it('reports an empty pool when every supply weight is zero', () => {
    const definitions = structuredClone(KIT_DEFINITIONS);
    const pool = definitions.pink.pools.find((pool) => pool.category === 'utility')!;
    pool.itemWeights = Object.fromEntries(pool.itemIds.map((id) => [id, 0]));
    expect(() => generatePaidKit('pink', CATALOG, definitions)).toThrow(/no eligible items/);
  });

  it('caps pink singleton supplies, including catalog additions and conflicting quantity overrides', () => {
    const definitions = structuredClone(KIT_DEFINITIONS);
    const catalog = CATALOG.map((item) =>
      item.id === 'smoke-grenade' ? { ...item, stackSize: 1 } : item,
    );
    const ids = { medical: 'vita-spray', grenade: 'deadline', utility: 'smoke-grenade' };
    for (const [category, id] of Object.entries(ids)) {
      const pool = definitions.pink.pools.find(
        (pool) => pool.category === category && !pool.isDefault,
      )!;
      pool.itemIds = [id];
      pool.min = 3;
      pool.max = 3;
      pool.quantityCaps = { [id]: 9 };
      pool.quantityRanges = { [id]: { min: 3, max: 9 } };
    }
    const result = generatePaidKit('pink', catalog, definitions, seeded(9));
    for (const id of Object.values(ids)) {
      expect(result.entries.filter((entry) => entry.itemId === id)).toEqual([
        { itemId: id, quantity: 1 },
      ]);
      expect(result.reveals!.find((reveal) => reveal.itemId === id)?.quantity).toBe(1);
    }
    expect(analyzeLoadout(result, catalog).warnings).toEqual([]);
  });
  it('never duplicates a singleton supply across configured pink pools', () => {
    const definitions = structuredClone(KIT_DEFINITIONS);
    definitions.pink.pools.find((pool) => pool.category === 'grenade')!.itemIds = ['deadline'];
    definitions.pink.pools.push({ category: 'grenade', itemIds: ['deadline'], min: 1, max: 1 });
    expect(() => generatePaidKit('pink', CATALOG, definitions, seeded(9))).toThrow(
      /No complete kit fits/,
    );
  });
  it('rolls every allowed Light Impact Grenade and Adrenaline Shot quantity without changing other supplies', () => {
    const seen = { grenades: new Set<number>(), stims: new Set<number>() };
    for (let seed = 1; seed <= 200; seed++) {
      const result = generatePaidKit('green', CATALOG, KIT_DEFINITIONS, seeded(seed));
      for (const entry of result.entries) {
        if (entry.itemId === 'light-impact-grenade') seen.grenades.add(entry.quantity);
        if (entry.itemId === 'adrenaline-shot') seen.stims.add(entry.quantity);
        if (['shrapnel-grenade', 'smoke-grenade', 'door-blocker'].includes(entry.itemId))
          expect(entry.quantity).toBe(1);
      }
      expect(analyzeLoadout(result).warnings).toEqual([]);
    }
    expect([...seen.grenades].sort()).toEqual([3, 4, 5]);
    expect([...seen.stims].sort()).toEqual([2, 3, 4]);
  });
});

describe('custom randomizers', () => {
  const preset: RandomizerPreset = {
    slots: [
      {
        id: 'weapon',
        category: 'weapon',
        pool: ['ferro', 'arpeggio'],
        fixedItemId: 'ferro',
        min: 1,
        max: 1,
        optional: false,
        levelMin: 2,
        levelMax: 4,
        attachments: ['stable-stock-i'],
      },
      { id: 'ammo', category: 'ammo', pool: ['heavy-ammo'], min: 30, max: 150, optional: false },
      {
        id: 'bonus',
        category: 'grenade',
        pool: ['shrapnel-grenade'],
        min: 1,
        max: 3,
        optional: true,
      },
    ],
  };

  it('supports fixed items, upgrade levels, attachments and total quantity ranges', () => {
    const quantities = new Set<number>();
    const levels = new Set<number>();
    for (let seed = 1; seed < 100; seed++) {
      const result = generateCustom(preset, CATALOG, seeded(seed));
      const weapon = result.entries[0];
      expect(weapon.itemId).toBe('ferro');
      expect(weapon.level).toBeGreaterThanOrEqual(2);
      expect(weapon.level).toBeLessThanOrEqual(4);
      expect(weapon.attachments).toEqual(['stable-stock-i']);
      expect(result.entries[1].quantity).toBeGreaterThanOrEqual(30);
      expect(result.entries[1].quantity).toBeLessThanOrEqual(150);
      quantities.add(result.entries[1].quantity);
      levels.add(weapon.level!);
    }
    expect(quantities.size).toBeGreaterThan(10);
    expect(levels.size).toBe(3);
  });

  it('can omit optional slots and skips empty optional pools', () => {
    const result = generateCustom(
      {
        slots: [
          ...preset.slots,
          { id: 'empty', category: 'utility', pool: [], min: 1, max: 1, optional: true },
        ],
      },
      CATALOG,
      () => 0,
    );
    expect(result.entries).toHaveLength(2);
    expect(result.reveals?.find((reveal) => reveal.id === 'bonus')?.quantity).toBe(0);
    expect(result.reveals?.find((reveal) => reveal.id === 'empty')?.itemId).toBeUndefined();
  });

  it('excludes Hullcracker from custom pools and rejects crafted fixed Hullcracker slots', () => {
    const weaponSlot = {
      ...preset.slots[0],
      fixedItemId: undefined,
      pool: ['hullcracker', 'ferro'],
    };
    const result = generateCustom({ slots: [weaponSlot] }, CATALOG, () => 0);
    expect(result.entries[0].itemId).toBe('ferro');
    expect(result.reveals?.[0].eligibleItemIds).toEqual(['ferro']);
    expect(() =>
      generateCustom({ slots: [{ ...weaponSlot, fixedItemId: 'hullcracker' }] }),
    ).toThrow(/Hullcracker is excluded/);
    expect(() => generateCustom({ slots: [{ ...weaponSlot, pool: ['hullcracker'] }] })).toThrow(
      /no eligible items/,
    );
  });

  it('reports empty required pools, invalid ranges and unsupported upgrades clearly', () => {
    expect(() =>
      generateCustom({ slots: [{ ...preset.slots[0], fixedItemId: undefined, pool: [] }] }),
    ).toThrow(/no eligible items/);
    expect(() => generateCustom({ slots: [{ ...preset.slots[0], min: 5, max: 1 }] })).toThrow(
      /minimum no greater/,
    );
    expect(() =>
      generateCustom({ slots: [{ ...preset.slots[0], fixedItemId: 'jupiter' }] }),
    ).toThrow(/supports upgrade levels/);
    expect(() => generateCustom({ slots: [] })).toThrow(/at least one slot/);
  });

  it('filters weapons that cannot support the requested upgrade range before choosing', () => {
    const result = generateCustom(
      { slots: [{ ...preset.slots[0], fixedItemId: undefined, pool: ['jupiter', 'ferro'] }] },
      CATALOG,
      () => 0,
    );
    expect(result.entries[0].itemId).toBe('ferro');
    expect(result.entries[0].level).toBe(2);
  });

  it('accepts attachment selections but mounts only one compatible mod per hardpoint', () => {
    const attachments = CATALOG.filter((item) => item.category === 'attachment').map(
      (item) => item.id,
    );
    expect(attachments.length).toBeGreaterThan(16);
    const result = generateCustom(
      { slots: [{ ...preset.slots[0], attachments }] },
      CATALOG,
      seeded(1),
    );
    expect(result.entries[0].attachments).toEqual([
      'compensator-i',
      'stable-stock-i',
      'angled-grip-i',
    ]);
    const warnings = analyzeLoadout(result).warnings.join(' ');
    expect(warnings).not.toMatch(/multiple attachments|incompatible|unverified/);
  });

  it('preserves experimental combinations and reports their compatibility/capacity warnings', () => {
    const result = generateCustom(
      {
        slots: [
          {
            id: 'weapon',
            category: 'weapon',
            pool: ['ferro'],
            min: 1,
            max: 1,
            optional: false,
            attachments: ['extended-medium-mag-i'],
          },
          {
            id: 'augment',
            category: 'augment',
            pool: ['looting-mk1'],
            min: 1,
            max: 1,
            optional: false,
          },
          {
            id: 'shield',
            category: 'shield',
            pool: ['heavy-shield'],
            min: 1,
            max: 1,
            optional: false,
          },
          {
            id: 'ammo',
            category: 'ammo',
            pool: ['light-ammo'],
            min: 999,
            max: 999,
            optional: false,
          },
          {
            id: 'medical',
            category: 'medical',
            pool: ['vita-spray'],
            min: 50,
            max: 50,
            optional: false,
          },
        ],
      },
      CATALOG,
      seeded(10),
    );
    expect(result.entries).toHaveLength(5);
    const warnings = analyzeLoadout(result).warnings.join(' ');
    expect(warnings).toMatch(/Heavy Shield is incompatible/);
    expect(result.entries[0].attachments).not.toContain('extended-medium-mag-i');
    expect(warnings).toMatch(/ammunition type/);
    expect(warnings).toMatch(/Backpack capacity exceeded/);
    expect(warnings).toMatch(/Weight capacity exceeded/);
  });
});

describe('equipment analysis', () => {
  it('allocates stack boundaries and combines repeated supply totals correctly', () => {
    const loadout: Loadout = {
      generatedAt: '',
      entries: [
        { itemId: 'looting-mk1', quantity: 1 },
        { itemId: 'bandage', quantity: 4 },
        { itemId: 'bandage', quantity: 2 },
        { itemId: 'medium-ammo', quantity: 81 },
      ],
    };
    const analysis = analyzeLoadout(loadout);
    expect(analysis.slotsUsed).toBe(4); // 6 bandages / 5 + 81 ammo / 80
    expect(analysis.capacity).toBe(18);
  });

  it('counts equipped equipment and mounted attachments in weight and estimated value', () => {
    const result = analyzeLoadout({
      generatedAt: '',
      entries: [
        { itemId: 'ferro', quantity: 1, level: 2, attachments: ['stable-stock-i'] },
        { itemId: 'looting-mk1', quantity: 1 },
        { itemId: 'light-shield', quantity: 1 },
        { itemId: 'heavy-ammo', quantity: 60 },
      ],
    });
    expect(result.slotsUsed).toBe(1);
    expect(result.weight).toBeCloseTo(
      lookup('ferro').weight +
        lookup('stable-stock-i').weight +
        lookup('looting-mk1').weight +
        lookup('light-shield').weight +
        lookup('heavy-ammo').weight * 60,
    );
    expect(result.totalValue).toBe(
      Math.round(
        lookup('ferro').value * 1.35 +
          lookup('stable-stock-i').value +
          lookup('looting-mk1').value +
          lookup('light-shield').value +
          lookup('heavy-ammo').value * 60,
      ),
    );
    expect(result.warnings).toEqual([]);
  });

  it('warns on duplicate attachment slots and an unknown catalog item', () => {
    const analysis = analyzeLoadout({
      generatedAt: '',
      entries: [
        { itemId: 'arpeggio', quantity: 1, attachments: ['silencer-i', 'compensator-i'] },
        { itemId: 'missing', quantity: 1 },
      ],
    });
    expect(analysis.warnings.join(' ')).toMatch(/multiple attachments in its muzzle/);
    expect(analysis.warnings.join(' ')).toMatch(/Unknown item/);
  });

  it('validates random source values instead of indexing beyond pools', () => {
    expect(() => generatePaidKit('green', CATALOG, KIT_DEFINITIONS, () => 1)).toThrow(
      /random source/,
    );
    expect(() =>
      generateCustom(
        {
          slots: [
            { id: 'w', category: 'weapon', pool: ['ferro'], min: 1, max: 1, optional: false },
          ],
        },
        CATALOG,
        () => NaN,
      ),
    ).toThrow(/random source/);
  });
});

describe('weighted paid attachments', () => {
  const weapon: Item = { ...lookup('tempest'), id: 'test-weapon', attachmentSlots: ['muzzle'] };
  const modification = (id: string, rarity: Item['rarity']): Item => ({
    ...lookup('compensator-i'),
    id,
    name: id,
    rarity,
    compatibleWeapons: [weapon.id],
    attachmentSlot: 'muzzle',
  });
  const items: Item[] = [
    weapon,
    modification('common-mod', 'common'),
    modification('green-mod', 'green'),
    modification('blue-mod', 'blue'),
    modification('pink-mod', 'pink'),
  ];
  const policy: AttachmentPolicy = {
    maxRarity: 'blue',
    chance: 1,
    weights: { none: 40, common: 50, green: 15, blue: 1, pink: 1000 },
  };

  it.each([
    [0, undefined],
    [39.999 / 106, undefined],
    [40 / 106, 'common-mod'],
    [89.999 / 106, 'common-mod'],
    [90 / 106, 'green-mod'],
    [104.999 / 106, 'green-mod'],
    [105 / 106, 'blue-mod'],
    [0.999999999, 'blue-mod'],
  ])('uses exact cumulative rarity boundaries at ticket %s', (ticket, expected) => {
    const result = rollPaidAttachments(weapon, items, policy, draws(0, ticket, 0));
    expect(result.attachments).toEqual(expected ? [expected] : []);
    expect(result.reveals).toHaveLength(1);
    expect(result.reveals[0].itemId).toBe(expected);
    expect(result.reveals[0].quantity).toBe(expected ? 1 : 0);
    expect(result.reveals[0].eligibleItemIds).toEqual(['common-mod', 'green-mod', 'blue-mod']);
  });

  it('respects chance boundaries separately from the weighted NONE outcome', () => {
    const certainCommon: AttachmentPolicy = {
      maxRarity: 'common',
      chance: 0.5,
      weights: { common: 1 },
    };
    expect(
      rollPaidAttachments(weapon, items, certainCommon, draws(0.4999, 0, 0)).attachments,
    ).toEqual(['common-mod']);
    expect(rollPaidAttachments(weapon, items, certainCommon, draws(0.5, 0, 0)).attachments).toEqual(
      [],
    );
    const disabled = rollPaidAttachments(weapon, items, { ...certainCommon, chance: 0 }, () => 0);
    expect(disabled.attachments).toEqual([]);
    expect(disabled.reveals[0]).toMatchObject({
      fixed: true,
      quantity: 0,
      kind: 'attachment',
      weaponId: weapon.id,
      attachmentSlot: 'muzzle',
    });
  });

  it('never selects unknown compatibility, wrong hardpoints, over-tier rarities or duplicate hardpoints', () => {
    const additional: Item[] = [
      { ...modification('unknown', 'common'), compatibleWeapons: undefined },
      { ...modification('incompatible', 'common'), compatibleWeapons: ['ferro'] },
      { ...modification('wrong-hardpoint', 'common'), attachmentSlot: 'stock' },
    ];
    const result = rollPaidAttachments(
      { ...weapon, attachmentSlots: ['muzzle', 'muzzle'] },
      [...items, ...additional],
      policy,
      draws(0, 0.5, 0),
    );
    expect(result.attachments).toEqual(['common-mod']);
    expect(result.reveals).toHaveLength(1);
    expect(result.reveals[0].eligibleItemIds).toEqual(['common-mod', 'green-mod', 'blue-mod']);
    const noCompatible = rollPaidAttachments(weapon, [weapon, ...additional], policy, () => 0);
    expect(noCompatible.attachments).toEqual([]);
    expect(noCompatible.reveals[0]).toMatchObject({
      fixed: true,
      quantity: 0,
      eligibleItemIds: [],
    });
  });

  it('weights rarity groups independently of item counts and keeps blue very rare', () => {
    const expanded = [
      ...items,
      ...Array.from({ length: 50 }, (_, index) => modification(`extra-blue-${index}`, 'blue')),
    ];
    const count = { none: 0, common: 0, green: 0, blue: 0 };
    const source = seeded(91);
    for (let index = 0; index < 10000; index++) {
      const result = rollPaidAttachments(weapon, expanded, { ...policy, chance: 0.65 }, source);
      const selected = expanded.find((item) => item.id === result.attachments[0]);
      count[(selected?.rarity ?? 'none') as keyof typeof count]++;
    }
    expect(count.none).toBeGreaterThan(count.common);
    expect(count.common).toBeGreaterThan(count.green);
    expect(count.green).toBeGreaterThan(count.blue * 5);
    expect(count.blue).toBeGreaterThan(10);
    expect(count.blue).toBeLessThan(150); // under 1.5% of hardpoints, even with fifty blue choices
  });

  it('enforces kit-tier attachment ceilings even if a configured policy requests higher rarity', () => {
    const definitions = structuredClone(KIT_DEFINITIONS);
    definitions.green.attachmentPolicy = {
      maxRarity: 'legendary',
      chance: 1,
      weights: { pink: 1 },
    };
    const result = generatePaidKit('green', CATALOG, definitions, seeded(9));
    expect(category(result, 'weapon')[0].attachments).toEqual([]);
    expect(
      result.reveals
        ?.filter((reveal) => reveal.kind === 'attachment')
        .every((reveal) => reveal.quantity === 0),
    ).toBe(true);
  });

  it('validates negative weights and invalid chance configurations', () => {
    expect(() => rollPaidAttachments(weapon, items, { ...policy, chance: 1.1 })).toThrow(
      EngineError,
    );
    expect(() =>
      rollPaidAttachments(weapon, items, { ...policy, weights: { common: -1 } }),
    ).toThrow(/non-negative/);
  });
});
