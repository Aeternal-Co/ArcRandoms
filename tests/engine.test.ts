import { describe, expect, it } from 'vitest';
import { CATALOG, KIT_DEFINITIONS, getItem, isRandomWeaponEligible } from '../src/lib/catalog';
import {
  analyzeLoadout,
  EngineError,
  generateCustom,
  generatePaidKit,
  rollPaidAttachments,
} from '../src/lib/engine';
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
function draws(...values: number[]) {
  let index = 0;
  return () => values[index++] ?? 0;
}

describe.each<KitTier>(['green', 'blue', 'pink'])('%s paid kits', (tier) => {
  it('always produces exactly one level-one weapon and matching-rarity augment', () => {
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
      if (tier === 'pink') expect(['medium', 'heavy']).toContain(shield.shieldClass);
      expect(ammunition.length).toBeGreaterThan(0);
      expect(ammunition.every((entry) => lookup(entry.itemId).ammoType === weapon.ammoType)).toBe(
        true,
      );
      expect(category(result, 'medical').length).toBeGreaterThanOrEqual(2);
      expect(category(result, 'grenade').length).toBeGreaterThan(0);
      expect(category(result, 'utility').length).toBeGreaterThan(0);
      const analysis = analyzeLoadout(result);
      expect(analysis.warnings).toEqual([]);
      expect(analysis.slotsUsed).toBeLessThanOrEqual(analysis.capacity);
      expect(analysis.weight).toBeLessThanOrEqual(analysis.weightCapacity);
      const actualStacks = result.entries
        .filter((entry) => !['weapon', 'augment', 'shield'].includes(lookup(entry.itemId).category))
        .reduce(
          (sum, entry) => sum + Math.ceil(entry.quantity / lookup(entry.itemId).stackSize),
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
      const baseline =
        tier === 'green'
          ? ['bandage', 'shield-recharger']
          : ['bandage', 'herbal-bandage', 'shield-recharger'];
      expect(amount(result, 'bandage')).toBe(tier === 'pink' ? 5 : 3);
      expect(amount(result, 'shield-recharger')).toBe({ green: 2, blue: 4, pink: 5 }[tier]);
      if (tier === 'blue') expect(amount(result, 'herbal-bandage')).toBe(2);
      if (tier !== 'green') expect(amount(result, 'vita-shot')).toBeLessThanOrEqual(1);
      if (tier === 'pink') {
        expect(amount(result, 'herbal-bandage')).toBeGreaterThanOrEqual(3);
        expect(amount(result, 'herbal-bandage')).toBeLessThanOrEqual(5);
        expect(amount(result, 'vita-shot')).toBeLessThanOrEqual(1);
      }
      const extraHealing = category(result, 'medical')
        .filter((entry) => !baseline.includes(entry.itemId))
        .reduce((sum, entry) => sum + entry.quantity, 0);
      expect(extraHealing).toBeGreaterThanOrEqual(1);
      expect(extraHealing).toBeLessThanOrEqual(stacks);
      for (const name of ['utility', 'grenade'] as const) {
        const entries = category(result, name);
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

describe('invalid paid-kit configuration', () => {
  it('rejects an invalid item-specific quantity range', () => {
    const definitions = structuredClone(KIT_DEFINITIONS);
    definitions.green.pools.find((pool) => pool.category === 'grenade')!.quantityRanges = {
      'light-impact-grenade': { min: 5, max: 3 },
    };
    expect(() => generatePaidKit('green', CATALOG, definitions)).toThrow(/per-item quantity range/);
  });
  it('removes Hullcracker even when an unreviewed paid pool explicitly includes it', () => {
    const definitions = structuredClone(KIT_DEFINITIONS);
    definitions.pink.pools.find((pool) => pool.category === 'weapon')!.itemIds = ['hullcracker'];
    expect(() => generatePaidKit('pink', CATALOG, definitions)).toThrow(/no eligible items/);
    expect(CATALOG.filter(isRandomWeaponEligible).some((item) => item.id === 'hullcracker')).toBe(
      false,
    );
  });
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

describe('paid-kit item-specific quantities', () => {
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

  it('allows every catalog attachment in an experimental preset and warns about conflicts', () => {
    const attachments = CATALOG.filter((item) => item.category === 'attachment').map(
      (item) => item.id,
    );
    expect(attachments.length).toBeGreaterThan(16);
    const result = generateCustom(
      { slots: [{ ...preset.slots[0], attachments }] },
      CATALOG,
      seeded(1),
    );
    expect(result.entries[0].attachments).toEqual(attachments);
    const warnings = analyzeLoadout(result).warnings.join(' ');
    expect(warnings).toMatch(/multiple attachments/);
    expect(warnings).toMatch(/incompatible|unverified/);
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
    expect(warnings).toMatch(/Extended Medium Mag I is incompatible/);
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
