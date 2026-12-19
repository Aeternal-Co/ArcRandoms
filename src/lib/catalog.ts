import type { Item, KitDefinition, KitTier } from './types';
import snapshot from './seed-items.json';

/** Reviewed public-data snapshot; values are estimates, never live market prices. */
export const CATALOG: Item[] = snapshot as Item[];

/** Hullcracker is intentionally unavailable to every random weapon selection. */
export function isBannedWeapon(item: Item): boolean {
  return item.category === 'weapon' && /hullcracker/i.test(`${item.id} ${item.name}`);
}
export function isRandomWeaponEligible(item: Item): boolean {
  return item.category === 'weapon' && !isBannedWeapon(item);
}

/** Standard combat equipment only: omit novelty food, drinks, instruments and toys. */
export function isRandomItemEligible(item: Item): boolean {
  return (
    !isBannedWeapon(item) &&
    !/fruit[ -]?mix|agave|wine|juice|guitar|banjo|harmonica|recorder|shaker|camera|firecracker|fireworks|white[ -]?flag/i.test(
      `${item.id} ${item.name}`,
    )
  );
}

const ammoIds = CATALOG.filter((entry) => entry.category === 'ammo').map((entry) => entry.id);
const tierIds = (category: Item['category'], tier: KitTier) =>
  CATALOG.filter(
    (entry) => entry.category === category && entry.rarity === tier && !isBannedWeapon(entry),
  ).map((entry) => entry.id);

/** Editable policy: ammo bounds count full stacks; other bounds count individual units. */
export const KIT_DEFINITIONS: Record<KitTier, KitDefinition> = {
  green: {
    tier: 'green',
    name: 'Green Paid Kit',
    description: 'Uncommon weapon and augment, light shield, and one stack of ammo.',
    revision: 4,
    attachmentPolicy: { maxRarity: 'common', chance: 0.65, weights: { none: 40, common: 50 } },
    pools: [
      { category: 'weapon', itemIds: tierIds('weapon', 'green'), min: 1, max: 1 },
      { category: 'augment', itemIds: tierIds('augment', 'green'), min: 1, max: 1 },
      { category: 'shield', itemIds: ['light-shield'], min: 1, max: 1 },
      { category: 'medical', itemIds: ['bandage'], min: 3, max: 3, isDefault: true },
      { category: 'medical', itemIds: ['shield-recharger'], min: 2, max: 2, isDefault: true },
      { category: 'medical', itemIds: ['herbal-bandage', 'sterilized-bandage'], min: 1, max: 1 },
      {
        category: 'grenade',
        itemIds: ['shrapnel-grenade', 'light-impact-grenade'],
        min: 1,
        max: 1,
        quantityRanges: { 'light-impact-grenade': { min: 3, max: 5 } },
      },
      {
        category: 'utility',
        itemIds: ['smoke-grenade', 'adrenaline-shot', 'door-blocker'],
        min: 1,
        max: 1,
        quantityRanges: { 'adrenaline-shot': { min: 2, max: 4 } },
      },
      { category: 'ammo', itemIds: ammoIds, min: 1, max: 1 },
    ],
  },
  blue: {
    tier: 'blue',
    name: 'Blue Paid Kit',
    description: 'Rare weapon and augment, compatible shield, and two stacks of ammo.',
    revision: 4,
    attachmentPolicy: {
      maxRarity: 'green',
      chance: 0.65,
      weights: { none: 40, common: 50, green: 15 },
    },
    pools: [
      { category: 'weapon', itemIds: tierIds('weapon', 'blue'), min: 1, max: 1 },
      { category: 'augment', itemIds: tierIds('augment', 'blue'), min: 1, max: 1 },
      { category: 'shield', itemIds: ['medium-shield', 'light-shield'], min: 1, max: 1 },
      { category: 'medical', itemIds: ['herbal-bandage'], min: 2, max: 2, isDefault: true },
      { category: 'medical', itemIds: ['bandage'], min: 3, max: 3, isDefault: true },
      { category: 'medical', itemIds: ['shield-recharger'], min: 4, max: 4, isDefault: true },
      {
        category: 'medical',
        itemIds: ['sterilized-bandage', 'surge-shield-recharger', 'vita-shot', 'defibrillator'],
        min: 1,
        max: 2,
        quantityCaps: { 'vita-shot': 1 },
      },
      { category: 'grenade', itemIds: ['heavy-fuze-grenade', 'showstopper'], min: 1, max: 2 },
      {
        category: 'utility',
        itemIds: ['smoke-grenade', 'zipline', 'barricade-kit'],
        min: 1,
        max: 2,
      },
      { category: 'ammo', itemIds: ammoIds, min: 2, max: 2 },
    ],
  },
  pink: {
    tier: 'pink',
    name: 'Pink Paid Kit',
    description: 'Epic weapon and augment, compatible shield, and three stacks of ammo.',
    revision: 5,
    attachmentPolicy: {
      maxRarity: 'blue',
      chance: 0.65,
      weights: { none: 40, common: 50, green: 15, blue: 1 },
    },
    pools: [
      { category: 'weapon', itemIds: tierIds('weapon', 'pink'), min: 1, max: 1 },
      { category: 'augment', itemIds: tierIds('augment', 'pink'), min: 1, max: 1 },
      { category: 'shield', itemIds: ['medium-shield', 'heavy-shield'], min: 1, max: 1 },
      { category: 'medical', itemIds: ['herbal-bandage'], min: 3, max: 5, isDefault: true },
      { category: 'medical', itemIds: ['bandage'], min: 5, max: 5, isDefault: true },
      { category: 'medical', itemIds: ['shield-recharger'], min: 5, max: 5, isDefault: true },
      {
        category: 'medical',
        itemIds: [
          'sterilized-bandage',
          'surge-shield-recharger',
          'vita-shot',
          'vita-spray',
          'defibrillator',
        ],
        min: 1,
        max: 3,
        quantityCaps: { 'vita-shot': 1 },
      },
      { category: 'grenade', itemIds: ['wolfpack', 'heavy-fuze-grenade'], min: 1, max: 3 },
      { category: 'utility', itemIds: ['smoke-grenade', 'zipline', 'snap-hook'], min: 1, max: 3 },
      { category: 'ammo', itemIds: ammoIds, min: 3, max: 3 },
    ],
  },
};

export function getItem(id: string, catalog: Item[] = CATALOG): Item | undefined {
  return catalog.find((entry) => entry.id === id);
}
