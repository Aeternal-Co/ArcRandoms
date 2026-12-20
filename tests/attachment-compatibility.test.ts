import { describe, expect, it } from 'vitest';
import { CATALOG, KIT_DEFINITIONS } from '../src/lib/catalog';
import {
  canEquipAttachment,
  weaponAttachmentSlots,
  REVIEWED_WEAPON_SLOTS,
} from '../src/lib/weapon-attachments';
import { generateCustom, generatePaidKit, rollPaidAttachments } from '../src/lib/engine';
import { restoreCachedItem } from '../src/lib/server/catalog';
const item = (id: string) => CATALOG.find((entry) => entry.id === id)!;

describe('weapon-side attachment compatibility', () => {
  it('reviews every catalog weapon and keeps each mod whitelist consistent with its hardpoints', () => {
    for (const weapon of CATALOG.filter((entry) => entry.category === 'weapon')) {
      expect(REVIEWED_WEAPON_SLOTS[weapon.id]).toBeDefined();
      expect(weapon.attachmentSlots).toEqual(weaponAttachmentSlots(weapon));
    }
    for (const mod of CATALOG.filter((entry) => entry.category === 'attachment'))
      for (const id of mod.compatibleWeapons!) expect(canEquipAttachment(item(id), mod)).toBe(true);
  });
  it.each([
    ['tempest', 'stable-stock-i', 'stock'],
    ['venator', 'silencer-ii', 'muzzle'],
  ] as const)(
    'rejects obsolete %s / %s fits even if both cached records incorrectly allow %s',
    (weaponId, modId, slot) => {
      const weapon = {
        ...item(weaponId),
        attachmentSlots: [...item(weaponId).attachmentSlots!, slot],
      };
      const mod = { ...item(modId), compatibleWeapons: [weaponId] };
      expect(canEquipAttachment(weapon, mod)).toBe(false);
      const result = rollPaidAttachments(
        weapon,
        [weapon, mod],
        {
          maxRarity: 'legendary',
          chance: 1,
          weights: { common: 1, green: 1, blue: 1, pink: 1, legendary: 1 },
        },
        () => 0,
      );
      expect(result.attachments).toEqual([]);
      expect(result.reveals.some((reveal) => reveal.attachmentSlot === slot)).toBe(false);
      expect(restoreCachedItem(weapon).attachmentSlots).not.toContain(slot);
      expect(restoreCachedItem(mod).compatibleWeapons).not.toContain(weaponId);
    },
  );
  it('requires explicit compatibility, matching magazine ammunition and the correct muzzle type', () => {
    expect(
      canEquipAttachment(item('tempest'), {
        ...item('angled-grip-i'),
        compatibleWeapons: undefined,
      }),
    ).toBe(false);
    expect(
      canEquipAttachment(item('tempest'), {
        ...item('extended-light-mag-i'),
        compatibleWeapons: ['tempest'],
      }),
    ).toBe(false);
    expect(
      canEquipAttachment(item('il-toro'), {
        ...item('silencer-i'),
        compatibleWeapons: ['il-toro'],
      }),
    ).toBe(false);
    expect(canEquipAttachment(item('tempest'), item('angled-grip-i'))).toBe(true);
    expect(canEquipAttachment(item('tempest'), item('extended-medium-mag-i'))).toBe(true);
  });
  it('keeps Tempest stocks out of paid results and old custom presets', () => {
    const definitions = structuredClone(KIT_DEFINITIONS);
    definitions.pink.pools.find((pool) => pool.category === 'weapon')!.itemIds = ['tempest'];
    for (let seed = 0; seed < 80; seed++) {
      const result = generatePaidKit('pink', CATALOG, definitions, () => seed / 80);
      const weapon = result.entries.find((entry) => entry.itemId === 'tempest')!;
      expect(weapon.attachments!.every((id) => item(id).attachmentSlot !== 'stock')).toBe(true);
    }
    const preset = {
      slots: [
        {
          id: 'gun',
          category: 'weapon' as const,
          pool: ['tempest', 'ferro'],
          min: 1,
          max: 1,
          optional: false,
          attachments: ['stable-stock-i', 'compensator-i', 'silencer-i'],
        },
      ],
    };
    expect(generateCustom(preset, CATALOG, () => 0).entries[0].attachments).toEqual([
      'compensator-i',
    ]);
    expect(generateCustom(preset, CATALOG, () => 0.99).entries[0].attachments).toEqual([
      'stable-stock-i',
      'compensator-i',
    ]);
  });
});
