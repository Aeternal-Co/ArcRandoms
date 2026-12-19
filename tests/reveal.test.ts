import { describe, expect, it } from 'vitest';
import { CATALOG } from '../src/lib/catalog';
import {
  CASE_HOLD_MS,
  CASE_SPIN_MS,
  CASE_STAGGER_MS,
  CASE_WINNER_INDEX,
  createRevealStrip,
  getVisibleReveals,
  revealQuantity,
} from '../src/lib/reveal';
import type { RevealSelection } from '../src/lib/types';

describe('individual case reveals', () => {
  it('shows a long strip with the pre-generated winner and trailing cards', () => {
    const selection: RevealSelection = {
      id: 'weapon',
      label: 'Weapon',
      itemId: 'burletta',
      quantity: 1,
      eligibleItemIds: ['burletta', 'arpeggio'],
    };
    const strip = createRevealStrip(selection, CATALOG);
    expect(CASE_SPIN_MS).toBe(5000);
    expect(CASE_STAGGER_MS).toBe(500);
    expect(CASE_HOLD_MS).toBe(500);
    expect(CASE_WINNER_INDEX).toBeGreaterThanOrEqual(40);
    expect(strip.filter((card) => card.winner)).toHaveLength(1);
    expect(strip[CASE_WINNER_INDEX].item?.id).toBe('burletta');
    expect(strip.length).toBeGreaterThan(CASE_WINNER_INDEX + 1);
    expect(strip.every((card) => selection.eligibleItemIds.includes(card.item!.id))).toBe(true);
  });
  it('does not create wheels for default supplies, ammunition, or any weapon attachment', () => {
    const base: RevealSelection = {
      id: 'weapon',
      label: 'Weapon',
      itemId: 'ferro',
      quantity: 1,
      eligibleItemIds: ['ferro'],
    };
    const reveals = [
      base,
      { ...base, id: 'bandages', itemId: 'bandage', isDefault: true },
      { ...base, id: 'herbals', itemId: 'herbal-bandage', quantity: 4, isDefault: true },
      { ...base, id: 'mod', itemId: 'compensator-i', kind: 'attachment' as const },
      { ...base, id: 'ammo', itemId: 'heavy-ammo', eligibleItemIds: ['heavy-ammo'] },
      { ...base, id: 'optional-ammo', itemId: undefined, eligibleItemIds: ['light-ammo'] },
      { ...base, id: 'legacy-attachment', itemId: 'compensator-i' },
      { ...base, id: 'grenade', itemId: 'shrapnel-grenade' },
    ];
    expect(
      getVisibleReveals({ entries: [], generatedAt: '', reveals }, CATALOG).map(
        (reveal) => reveal.id,
      ),
    ).toEqual(['weapon', 'grenade']);
  });
  it('can land on an empty attachment slot without inventing an item', () => {
    const selection: RevealSelection = {
      id: 'muzzle',
      label: 'Muzzle attachment',
      quantity: 0,
      eligibleItemIds: ['muzzle-brake-i'],
      kind: 'attachment',
    };
    const strip = createRevealStrip(selection, CATALOG);
    expect(strip[CASE_WINNER_INDEX]).toEqual({ item: undefined, winner: true });
    expect(revealQuantity(selection)).toBe('Not equipped');
  });
  it('labels default item quantities and exact ammo stacks individually', () => {
    const medical: RevealSelection = {
      id: 'bandages',
      label: 'Bandages',
      itemId: 'bandage',
      quantity: 3,
      eligibleItemIds: ['bandage'],
      fixed: true,
    };
    expect(
      revealQuantity(
        medical,
        CATALOG.find((item) => item.id === 'bandage'),
      ),
    ).toBe('×3');
    const ammo = CATALOG.find((item) => item.id === 'heavy-ammo')!;
    expect(
      revealQuantity({ ...medical, itemId: ammo.id, quantity: ammo.stackSize * 3 }, ammo),
    ).toBe(`×${ammo.stackSize * 3} · 3 stacks`);
    const weapon = CATALOG.find((item) => item.id === 'ferro')!;
    expect(revealQuantity({ ...medical, itemId: weapon.id, level: 3, quantity: 1 }, weapon)).toBe(
      'Level III',
    );
  });
});
