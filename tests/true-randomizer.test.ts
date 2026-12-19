import { describe, expect, it } from 'vitest';
import { CATALOG, isRandomItemEligible, isRandomWeaponEligible } from '../src/lib/catalog';
import { analyzeLoadout, EngineError } from '../src/lib/engine';
import { getVisibleReveals } from '../src/lib/reveal';
import { generateTrueRandomizer, TRUE_RANDOMIZER_POLICY } from '../src/lib/true-randomizer';
import type { Item, Loadout } from '../src/lib/types';

function seeded(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let value = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}
const lookup = (id: string, catalog = CATALOG) => catalog.find((item) => item.id === id)!;
const total = (loadout: Loadout, id: string) =>
  loadout.entries
    .filter((entry) => entry.itemId === id)
    .reduce((sum, entry) => sum + entry.quantity, 0);
function withWeaponChance(draw: number, seed = 1) {
  const next = seeded(seed);
  let first = true;
  return () => {
    if (first) {
      first = false;
      return draw;
    }
    return next();
  };
}

describe('True Randomizer', () => {
  it('generates complete compatible kits with eight or nine visible rolls and hidden default/ammo/attachment outcomes', () => {
    for (let seed = 1; seed <= 240; seed++) {
      const result = generateTrueRandomizer(CATALOG, seeded(seed));
      expect(result.mode).toBe('true-randomizer');
      expect(result.tier).toBeUndefined();
      const weapon = result.entries.filter((entry) => lookup(entry.itemId).category === 'weapon');
      expect([1, 2]).toContain(weapon.length);
      for (const entry of weapon) {
        expect(entry.quantity).toBe(1);
        expect(entry.itemId).not.toBe('hullcracker');
        expect(entry.level).toBeGreaterThanOrEqual(1);
        expect(entry.level).toBeLessThanOrEqual(Math.min(4, lookup(entry.itemId).maxLevel ?? 4));
      }
      expect(analyzeLoadout(result).warnings).toEqual([]);
      const defaults = result.reveals!.filter((selection) => selection.isDefault);
      expect(defaults).toHaveLength(3);
      for (const configured of TRUE_RANDOMIZER_POLICY.defaults) {
        const selected = defaults.find((selection) => selection.itemId === configured.itemId)!;
        expect(selected.quantity).toBeGreaterThanOrEqual(configured.min);
        expect(selected.quantity).toBeLessThanOrEqual(configured.max);
      }
      const visible = getVisibleReveals(result, CATALOG);
      expect(visible.map((selection) => selection.label)).toEqual([
        'Weapon',
        ...(weapon.length === 2 ? ['Secondary weapon'] : []),
        'Augment',
        'Shield',
        'Medical supplies',
        'Grenade 1',
        'Grenade 2',
        'Utility 1',
        'Utility 2',
      ]);
      expect(new Set(visible.map((selection) => selection.id)).size).toBe(7 + weapon.length);
      expect(new Set(result.reveals!.map((selection) => selection.id)).size).toBe(
        result.reveals!.length,
      );
      expect(
        visible.every((selection) => !selection.isDefault && selection.kind !== 'attachment'),
      ).toBe(true);
      const ammunition = result.entries.filter((entry) => lookup(entry.itemId).category === 'ammo');
      for (const entry of weapon)
        expect(
          ammunition.some((ammo) => lookup(ammo.itemId).ammoType === lookup(entry.itemId).ammoType),
        ).toBe(true);
      for (const ammo of ammunition) {
        const count = weapon.filter(
          (entry) => lookup(entry.itemId).ammoType === lookup(ammo.itemId).ammoType,
        ).length;
        expect(ammo.quantity).toBe(
          lookup(ammo.itemId).stackSize * TRUE_RANDOMIZER_POLICY.ammoStacks * count,
        );
      }
      for (const entry of result.entries) {
        expect(entry.itemId).not.toBe('emperor-beacon');
        expect(isRandomItemEligible(lookup(entry.itemId))).toBe(true);
        if (lookup(entry.itemId).stackSize === 1 || entry.itemId === 'vita-shot')
          expect(total(result, entry.itemId)).toBe(1);
      }
      for (const reveal of result.reveals!)
        expect(reveal.eligibleItemIds).not.toContain('emperor-beacon');
    }
  });

  it.each([
    [0, 2],
    [0.499999, 2],
    [0.5, 1],
    [0.999999, 1],
  ])('uses the exact 50%% threshold at %s (%s weapons)', (draw, count) => {
    const result = generateTrueRandomizer(CATALOG, withWeaponChance(draw, 7));
    expect(
      result.entries.filter((entry) => lookup(entry.itemId).category === 'weapon'),
    ).toHaveLength(count);
  });

  it('preserves the initial second-weapon decision across complete-kit retries', () => {
    let dual = 0;
    for (let seed = 1; seed <= 400; seed++) {
      const expected = seeded(seed)() < 0.5 ? 2 : 1;
      const result = generateTrueRandomizer(CATALOG, seeded(seed));
      const weapons = result.entries.filter((entry) => lookup(entry.itemId).category === 'weapon');
      expect(weapons).toHaveLength(expected);
      if (weapons.length === 2) dual++;
    }
    expect(dual / 400).toBeGreaterThan(0.45);
    expect(dual / 400).toBeLessThan(0.55);
  });

  it.each(['shared', 'different'])(
    'supplies ammunition for both weapons with %s ammo types',
    (mode) => {
      const available = CATALOG.filter(isRandomWeaponEligible);
      const first = available[0];
      const second = available.find(
        (item) =>
          item.id !== first.id &&
          (mode === 'shared' ? item.ammoType === first.ammoType : item.ammoType !== first.ammoType),
      )!;
      const catalog = CATALOG.filter(
        (item) => item.category !== 'weapon' || [first.id, second.id].includes(item.id),
      );
      const result = generateTrueRandomizer(catalog, withWeaponChance(0, 9));
      expect(
        result.entries.filter((entry) => lookup(entry.itemId, catalog).category === 'weapon'),
      ).toHaveLength(2);
      const ammo = result.entries.filter(
        (entry) => lookup(entry.itemId, catalog).category === 'ammo',
      );
      expect(ammo).toHaveLength(mode === 'shared' ? 1 : 2);
      for (const entry of ammo) {
        const item = lookup(entry.itemId, catalog);
        expect(entry.quantity).toBe(
          item.stackSize * TRUE_RANDOMIZER_POLICY.ammoStacks * (mode === 'shared' ? 2 : 1),
        );
      }
      expect(analyzeLoadout(result, catalog).warnings).toEqual([]);
    },
  );

  it('gives each weapon its own levels and compatible attachments', () => {
    const catalog = CATALOG.filter(
      (item) => item.category !== 'weapon' || ['venator', 'tempest'].includes(item.id),
    );
    let differentLevels = 0;
    const modifiedSlots = new Set<number>();
    for (let seed = 1; seed <= 60; seed++) {
      const result = generateTrueRandomizer(catalog, withWeaponChance(0, seed));
      const weapons = result.entries.filter(
        (entry) => lookup(entry.itemId, catalog).category === 'weapon',
      );
      expect(weapons).toHaveLength(2);
      expect(weapons[0].itemId).not.toBe(weapons[1].itemId);
      if (weapons[0].level !== weapons[1].level) differentLevels++;
      for (const [index, entry] of weapons.entries()) {
        if (entry.attachments?.length) modifiedSlots.add(index);
        const hardpoints = new Set<string>();
        for (const id of entry.attachments ?? []) {
          const mod = lookup(id, catalog);
          expect(mod.compatibleWeapons).toContain(entry.itemId);
          expect(hardpoints.has(mod.attachmentSlot!)).toBe(false);
          hardpoints.add(mod.attachmentSlot!);
        }
      }
      expect(analyzeLoadout(result, catalog).warnings).toEqual([]);
    }
    expect(differentLevels).toBeGreaterThan(0);
    expect(modifiedSlots).toEqual(new Set([0, 1]));
  });

  it('does not silently drop the second weapon when a two-weapon kit cannot fit', () => {
    const catalog = CATALOG.filter(
      (item) => item.category !== 'weapon' || item.id === 'venator',
    ).map((item) => ({
      ...item,
      weight: item.category === 'weapon' ? 1 : 0,
      ...(item.category === 'augment' ? { weightCapacity: 1 } : {}),
    }));
    expect(() => generateTrueRandomizer(catalog, withWeaponChance(0, 1))).toThrow(
      /No complete True Randomizer kit fits/,
    );
    const result = generateTrueRandomizer(catalog, withWeaponChance(0.5, 1));
    expect(
      result.entries.filter((entry) => lookup(entry.itemId, catalog).category === 'weapon'),
    ).toHaveLength(1);
    expect(analyzeLoadout(result, catalog).warnings).toEqual([]);
  });

  it('handles a one-weapon catalog without duplicate reveal identifiers', () => {
    const catalog = CATALOG.filter((item) => item.category !== 'weapon' || item.id === 'venator');
    const result = generateTrueRandomizer(catalog, withWeaponChance(0, 8));
    expect(result.entries.filter((entry) => entry.itemId === 'venator')).toHaveLength(2);
    expect(new Set(result.reveals!.map((reveal) => reveal.id)).size).toBe(result.reveals!.length);
    expect(analyzeLoadout(result, catalog).warnings).toEqual([]);
  });

  it('can use every eligible weapon, including Rascal and legendary weapons, and every supported level', () => {
    for (const [index, weapon] of CATALOG.filter(isRandomWeaponEligible).entries()) {
      const catalog = CATALOG.filter((item) => item.category !== 'weapon' || item.id === weapon.id);
      const levels = new Set<number>();
      for (let seed = 1; seed <= 64; seed++) {
        const result = generateTrueRandomizer(catalog, seeded(seed + index * 100));
        const selected = result.entries.find((entry) => entry.itemId === weapon.id)!;
        expect(selected).toBeDefined();
        levels.add(selected.level!);
        expect(analyzeLoadout(result, catalog).warnings).toEqual([]);
      }
      expect([...levels].sort()).toEqual(
        Array.from({ length: Math.min(4, weapon.maxLevel ?? 4) }, (_, index) => index + 1),
      );
    }
  });

  it('supports every usable item in its medical, grenade and utility pools without rarity filters', () => {
    const result = generateTrueRandomizer(CATALOG, seeded(27));
    const medical = result.reveals!.find((selection) => selection.id === 'true-medical')!;
    expect(new Set(medical.eligibleItemIds)).toEqual(
      new Set(
        CATALOG.filter(
          (item) =>
            item.category === 'medical' &&
            isRandomItemEligible(item) &&
            !['bandage', 'shield-recharger'].includes(item.id),
        ).map((item) => item.id),
      ),
    );
    for (const id of ['fruit-mix', 'agave-juice'])
      expect(medical.eligibleItemIds).not.toContain(id);
    const grenade = result.reveals!.find((selection) => selection.id === 'true-grenade-1')!;
    expect(grenade.eligibleItemIds).toContain('wolfpack');
    expect(grenade.eligibleItemIds).toContain('deadline');
    expect(grenade.eligibleItemIds).toContain('light-impact-grenade');
    const utility = result.reveals!.find((selection) => selection.id === 'true-utility-1')!;
    expect(utility.eligibleItemIds).toEqual(
      expect.arrayContaining([
        'adrenaline-shot',
        'barricade-kit',
        'snap-hook',
        'gas-mine',
        'pulse-mine',
        'explosive-mine',
        'jolt-mine',
      ]),
    );
    expect(utility.eligibleItemIds).not.toContain('fruit-mix');
  });

  it('randomizes only documented compatible attachments, including the higher rarities', () => {
    const seen = new Set<string>();
    let emptyHardpoints = 0;
    for (let seed = 1; seed <= 480; seed++) {
      const result = generateTrueRandomizer(CATALOG, seeded(seed));
      const weapon = result.entries.find((entry) => lookup(entry.itemId).category === 'weapon')!;
      const hardpoints = new Set<string>();
      for (const id of weapon.attachments ?? []) {
        const attachment = lookup(id);
        expect(attachment.compatibleWeapons).toContain(weapon.itemId);
        expect(hardpoints.has(attachment.attachmentSlot!)).toBe(false);
        hardpoints.add(attachment.attachmentSlot!);
        seen.add(attachment.rarity);
      }
      emptyHardpoints += result.reveals!.filter(
        (selection) => selection.kind === 'attachment' && !selection.itemId,
      ).length;
    }
    expect(seen).toEqual(
      new Set(
        CATALOG.filter(
          (item) =>
            item.category === 'attachment' &&
            item.compatibleWeapons?.some((id) => {
              const weapon = lookup(id);
              return !!weapon && isRandomWeaponEligible(weapon);
            }),
        ).map((item) => item.rarity),
      ),
    );
    expect(emptyHardpoints).toBeGreaterThan(0);
  });

  it('caps singleton supplies and Vita Shot across repeated supply slots', () => {
    const catalog = CATALOG.filter(
      (item) => item.category !== 'grenade' || ['wolfpack', 'shrapnel-grenade'].includes(item.id),
    );
    let wolfpacks = 0;
    for (let seed = 1; seed <= 80; seed++) {
      const result = generateTrueRandomizer(catalog, seeded(seed));
      expect(total(result, 'wolfpack')).toBeLessThanOrEqual(1);
      expect(total(result, 'vita-shot')).toBeLessThanOrEqual(1);
      if (total(result, 'wolfpack')) wolfpacks++;
    }
    expect(wolfpacks).toBeGreaterThan(0);
  });

  it('uses the full special grenade and stim quantity ranges', () => {
    const grenades = new Set<number>();
    const stims = new Set<number>();
    for (let seed = 1; seed <= 480; seed++) {
      const result = generateTrueRandomizer(CATALOG, seeded(seed));
      for (const selection of result.reveals!) {
        if (selection.itemId === 'light-impact-grenade') grenades.add(selection.quantity);
        if (selection.itemId === 'adrenaline-shot') stims.add(selection.quantity);
      }
    }
    expect([...grenades].sort()).toEqual([3, 4, 5]);
    expect([...stims].sort()).toEqual([2, 3, 4]);
  });

  it('does not mutate the supplied catalog or prior outcomes', () => {
    const catalog = structuredClone(CATALOG);
    const first = generateTrueRandomizer(catalog, seeded(8));
    const saved = structuredClone(first);
    generateTrueRandomizer(catalog, seeded(29));
    expect(catalog).toEqual(CATALOG);
    expect(first).toEqual(saved);
  });

  it('fails clearly for empty or incompatible required pools and impossible inventories', () => {
    expect(() => generateTrueRandomizer([])).toThrow(/ammunition pool has no eligible/);
    expect(() =>
      generateTrueRandomizer(CATALOG.filter((item) => item.category !== 'weapon')),
    ).toThrow(/weapon pool has no eligible/);
    expect(() => generateTrueRandomizer(CATALOG.filter((item) => item.id !== 'bandage'))).toThrow(
      /needs bandage/,
    );
    const incompatible = CATALOG.map((item) =>
      item.category === 'augment' ? { ...item, compatibleShields: [] } : item,
    );
    expect(() => generateTrueRandomizer(incompatible)).toThrow(
      /compatible augment pool has no eligible/,
    );
    const noSpace = CATALOG.map((item) =>
      item.category === 'augment' ? { ...item, capacity: 1 } : item,
    );
    expect(() => generateTrueRandomizer(noSpace, seeded(1))).toThrow(
      /No complete True Randomizer kit fits/,
    );
    const singletonOnly = CATALOG.filter(
      (item) => item.category !== 'grenade' || item.id === 'wolfpack',
    );
    expect(() => generateTrueRandomizer(singletonOnly, seeded(1))).toThrow(
      /No complete True Randomizer kit fits/,
    );
  });

  it('rejects invalid random sources and invalid catalog statistics', () => {
    for (const value of [-1, 1, NaN, Infinity])
      expect(() => generateTrueRandomizer(CATALOG, () => value)).toThrow(EngineError);
    const malformed: Item[] = [...CATALOG, { ...CATALOG[0], id: 'bad-stack', stackSize: 0 }];
    expect(() => generateTrueRandomizer(malformed, seeded(1))).toThrow(/statistics are invalid/);
  });
});
