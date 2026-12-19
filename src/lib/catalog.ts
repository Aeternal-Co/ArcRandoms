import type { Item, KitDefinition, KitPool, KitTier, Rarity } from './types';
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
export function isPaidWeaponEligible(item: Item, tier: KitTier): boolean {
  return isRandomWeaponEligible(item) && !(tier === 'blue' && item.id === 'rascal');
}

/** Standard combat equipment only: omit novelty items and Emperor Beacon. */
export function isRandomItemEligible(item: Item): boolean {
  return (
    !isBannedWeapon(item) &&
    !/emperor[ -]?beacon|fruit[ -]?mix|agave|wine|juice|guitar|banjo|harmonica|recorder|shaker|camera|firecracker|fireworks|white[ -]?flag/i.test(
      `${item.id} ${item.name}`,
    )
  );
}

const MINES = new Set(['gas-mine', 'pulse-mine', 'explosive-mine', 'jolt-mine', 'deadline']);

/** Paid utility rolls can include mines without changing saved custom slot categories. */
export function isPaidPoolItemEligible(
  item: Item,
  category: KitPool['category'],
  tier: KitTier,
): boolean {
  return (
    (category === 'random'
      ? ['medical', 'grenade', 'utility'].includes(item.category) &&
        !['bandage', 'shield-recharger'].includes(item.id)
      : item.category === category ||
        (category === 'utility' && item.category === 'grenade' && MINES.has(item.id))) &&
    isRandomItemEligible(item) &&
    (!['weapon', 'augment'].includes(item.category) || item.rarity === tier) &&
    (item.category !== 'weapon' || isPaidWeaponEligible(item, tier)) &&
    !(tier === 'pink' && item.id === 'wolfpack')
  );
}

const basicUtilities = [
  'smoke-grenade',
  'adrenaline-shot',
  'door-blocker',
  'barricade-kit',
  'gas-mine',
  'pulse-mine',
  'crash-mat',
  'noisemaker',
];
const advancedUtilities = [...basicUtilities, 'zipline', 'explosive-mine', 'jolt-mine'];
const epicUtilities = [...advancedUtilities, 'deadline'];
const rarityOrder: Rarity[] = ['common', 'green', 'blue', 'pink', 'legendary'];

/** Lower supplies lose 15% per rarity step; Epic doubles blue grenade/gadget weight. */
export function paidItemWeights(itemIds: string[], tier: KitTier): Record<string, number> {
  const ordinary = itemIds.filter((id) => id !== 'snap-hook');
  const weights = Object.fromEntries(
    ordinary.map((id) => {
      const item = CATALOG.find((candidate) => candidate.id === id);
      const distance = item
        ? Math.max(0, rarityOrder.indexOf(tier) - rarityOrder.indexOf(item.rarity))
        : 0;
      const blueSupplyBoost =
        tier === 'pink' && item?.rarity === 'blue' && ['grenade', 'utility'].includes(item.category)
          ? 2
          : 1;
      return [id, 0.85 ** distance * blueSupplyBoost];
    }),
  );
  if (itemIds.includes('snap-hook')) {
    const total = Object.values(weights).reduce((sum, weight) => sum + weight, 0);
    let allocated = 0;
    for (const [index, id] of ordinary.entries()) {
      weights[id] = index === ordinary.length - 1 ? 99 - allocated : (weights[id] / total) * 99;
      allocated += weights[id];
    }
    weights['snap-hook'] = 1;
  }
  return weights;
}

function randomSupplyPool(tier: 'blue' | 'pink', index: number): KitPool {
  const items = CATALOG.filter((item) => isPaidPoolItemEligible(item, 'random', tier));
  return {
    category: 'random',
    label: tier === 'blue' ? 'Random item' : `Random item ${index + 1}`,
    itemIds: items.map((item) => item.id),
    min: 1,
    max: tier === 'blue' ? 2 : 3,
    quantityCaps: { 'vita-shot': 1 },
    quantityRanges: {
      'light-impact-grenade': { min: 3, max: 5 },
      'adrenaline-shot': { min: 2, max: 4 },
    },
    itemWeights: paidItemWeights(
      items.map((item) => item.id),
      tier,
    ),
  };
}

const ammoIds = CATALOG.filter((entry) => entry.category === 'ammo').map((entry) => entry.id);
const tierIds = (category: Item['category'], tier: KitTier) =>
  CATALOG.filter((entry) => isPaidPoolItemEligible(entry, category, tier)).map((entry) => entry.id);

/** Editable policy: ammo bounds count full stacks; other bounds count individual units. */
export const KIT_DEFINITIONS: Record<KitTier, KitDefinition> = {
  green: {
    tier: 'green',
    name: 'Uncommon Kit',
    description: 'Uncommon weapon and augment, light shield, and one stack of ammo.',
    revision: 6,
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
        itemIds: [...basicUtilities],
        min: 1,
        max: 1,
        quantityRanges: { 'adrenaline-shot': { min: 2, max: 4 } },
      },
      { category: 'ammo', itemIds: ammoIds, min: 1, max: 1 },
    ],
  },
  blue: {
    tier: 'blue',
    name: 'Rare Kit',
    description: 'Rare weapon and augment, compatible shield, and two stacks of ammo.',
    revision: 9,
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
        itemIds: [...advancedUtilities],
        min: 1,
        max: 2,
        quantityRanges: { 'adrenaline-shot': { min: 2, max: 4 } },
      },
      { category: 'ammo', itemIds: ammoIds, min: 2, max: 2 },
      randomSupplyPool('blue', 0),
    ],
  },
  pink: {
    tier: 'pink',
    name: 'Epic Kit',
    description: 'Epic weapon and augment, compatible shield, and three stacks of ammo.',
    revision: 11,
    attachmentPolicy: {
      maxRarity: 'blue',
      chance: 0.65,
      weights: { none: 40, common: 50, green: 15, blue: 1 },
    },
    pools: [
      { category: 'weapon', itemIds: tierIds('weapon', 'pink'), min: 1, max: 1 },
      { category: 'augment', itemIds: tierIds('augment', 'pink'), min: 1, max: 1 },
      {
        category: 'shield',
        itemIds: ['medium-shield', 'heavy-shield', 'light-shield'],
        min: 1,
        max: 1,
      },
      { category: 'medical', itemIds: ['herbal-bandage'], min: 3, max: 5, isDefault: true },
      { category: 'medical', itemIds: ['bandage'], min: 5, max: 5, isDefault: true },
      { category: 'medical', itemIds: ['shield-recharger'], min: 5, max: 5, isDefault: true },
      {
        category: 'medical',
        itemIds: [
          'herbal-bandage',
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
      {
        category: 'grenade',
        itemIds: CATALOG.filter((item) => isPaidPoolItemEligible(item, 'grenade', 'pink')).map(
          (item) => item.id,
        ),
        min: 1,
        max: 3,
        quantityRanges: { 'light-impact-grenade': { min: 3, max: 5 } },
      },
      {
        category: 'utility',
        itemIds: [...epicUtilities, 'snap-hook'],
        min: 1,
        max: 3,
        quantityRanges: { 'adrenaline-shot': { min: 2, max: 4 } },
        itemWeights: {
          ...Object.fromEntries(epicUtilities.map((id) => [id, 99 / epicUtilities.length])),
          'snap-hook': 1,
        },
      },
      { category: 'ammo', itemIds: ammoIds, min: 3, max: 3 },
      randomSupplyPool('pink', 0),
      randomSupplyPool('pink', 1),
    ],
  },
};

// Inherit lower supply/shield options; weapons and augments retain their kit rarity.
for (const [tier, previous] of [
  ['blue', 'green'],
  ['pink', 'blue'],
] as const) {
  for (const pool of KIT_DEFINITIONS[tier].pools.filter(
    (pool) => !pool.isDefault && !['weapon', 'augment', 'random'].includes(pool.category),
  )) {
    const inherited = KIT_DEFINITIONS[previous].pools
      .filter((candidate) => !candidate.isDefault && candidate.category === pool.category)
      .flatMap((candidate) => candidate.itemIds);
    pool.itemIds = [...new Set([...inherited, ...pool.itemIds])].filter((id) => {
      const item = CATALOG.find((candidate) => candidate.id === id);
      return item && isPaidPoolItemEligible(item, pool.category, tier);
    });
    if (pool.category === 'grenade')
      pool.quantityRanges = { ...pool.quantityRanges, 'light-impact-grenade': { min: 3, max: 5 } };
  }
}
for (const definition of Object.values(KIT_DEFINITIONS))
  for (const pool of definition.pools)
    if (!pool.isDefault && pool.category !== 'ammo')
      pool.itemWeights = paidItemWeights(pool.itemIds, definition.tier);

export function getItem(id: string, catalog: Item[] = CATALOG): Item | undefined {
  return catalog.find((entry) => entry.id === id);
}
