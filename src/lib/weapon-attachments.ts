import type { Item } from './types';

/** Weapon-side slots checked against the individual wiki infoboxes, 2026-12-20.
 * Keep these independent of mod-side lists, which can contain obsolete fits.
 * Sources and review limits: docs/ATTACHMENTS.md.
 */
export const REVIEWED_WEAPON_SLOTS: Readonly<Record<string, readonly string[]>> = {
  ferro: ['muzzle', 'underbarrel', 'stock'],
  stitcher: ['muzzle', 'underbarrel', 'magazine', 'stock'],
  burletta: ['muzzle', 'magazine'],
  anvil: ['muzzle'],
  arpeggio: ['muzzle', 'underbarrel', 'magazine', 'stock'],
  'il-toro': ['muzzle', 'underbarrel', 'magazine', 'stock'],
  venator: ['underbarrel', 'magazine'],
  torrente: ['muzzle', 'magazine', 'stock'],
  osprey: ['muzzle', 'underbarrel', 'magazine', 'stock'],
  renegade: ['muzzle', 'magazine', 'stock'],
  tempest: ['muzzle', 'underbarrel', 'magazine'],
  bettina: ['muzzle', 'underbarrel', 'stock'],
  bobcat: ['muzzle', 'underbarrel', 'magazine', 'stock'],
  vulcano: ['muzzle', 'underbarrel', 'magazine', 'stock'],
  hullcracker: ['underbarrel', 'stock'],
  jupiter: [],
  equalizer: [],
  'aphelion-rifle': ['underbarrel', 'stock'],
  bantam: [],
  canto: ['muzzle', 'underbarrel', 'magazine', 'stock'],
  dolabra: [],
  hairpin: ['magazine'],
  kettle: ['muzzle', 'underbarrel', 'magazine', 'stock'],
  rascal: [],
  rattler: ['muzzle', 'underbarrel', 'stock'],
  stiletto: ['muzzle', 'underbarrel', 'stock'],
};

export function weaponAttachmentSlots(weapon: Item): string[] {
  if (weapon.category !== 'weapon') return [];
  return [...new Set(REVIEWED_WEAPON_SLOTS[weapon.id] ?? weapon.attachmentSlots ?? [])];
}

/** Both sides must agree; a mod whitelist alone cannot invent a weapon hardpoint. */
export function canEquipAttachment(weapon: Item, attachment: Item): boolean {
  if (
    weapon.category !== 'weapon' ||
    attachment.category !== 'attachment' ||
    !attachment.attachmentSlot ||
    !weaponAttachmentSlots(weapon).includes(attachment.attachmentSlot) ||
    !attachment.compatibleWeapons?.includes(weapon.id)
  )
    return false;
  if (attachment.attachmentSlot === 'muzzle')
    return attachment.id.startsWith('shotgun-') === (weapon.ammoType === 'shotgun');
  if (attachment.attachmentSlot === 'magazine') {
    const magazineType = /^extended-(light|medium|shotgun)-mag(?:-|$)/.exec(attachment.id)?.[1];
    if (magazineType && magazineType !== weapon.ammoType) return false;
  }
  return true;
}
