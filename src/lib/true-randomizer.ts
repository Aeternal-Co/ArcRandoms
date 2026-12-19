import { CATALOG, isRandomItemEligible, isRandomWeaponEligible } from './catalog';
import { analyzeLoadout, EngineError, rollPaidAttachments } from './engine';
import type { AttachmentPolicy, Item, Loadout, LoadoutEntry, RevealSelection } from './types';

/** Reviewed local policy; ammunition counts full stacks, other quantities count units. */
export const TRUE_RANDOMIZER_POLICY = {
  ammoStacks: 2,
  secondWeaponChance: 0.5,
  maxAttempts: 512,
  supplies: { min: 1, max: 3 },
  defaults: [
    { itemId: 'herbal-bandage', min: 1, max: 5 },
    { itemId: 'bandage', min: 3, max: 5 },
    { itemId: 'shield-recharger', min: 3, max: 5 },
  ],
  quantityRanges: {
    'light-impact-grenade': { min: 3, max: 5 },
    'adrenaline-shot': { min: 2, max: 4 },
  } as Record<string, { min: number; max: number }>,
  attachments: {
    maxRarity: 'legendary',
    chance: 0.8,
    weights: { none: 1, common: 1, green: 1, blue: 1, pink: 1, legendary: 1 },
  } satisfies AttachmentPolicy,
};

const MINES = new Set(['gas-mine', 'pulse-mine', 'explosive-mine', 'jolt-mine', 'deadline']);
type Random = () => number;

function sample(rng: Random): number {
  const value = rng();
  if (!Number.isFinite(value) || value < 0 || value >= 1)
    throw new EngineError(
      'The random source must return a number from 0 up to 1.',
      'INVALID_RANDOM_SOURCE',
    );
  return value;
}

function integer(min: number, max: number, rng: Random): number {
  return min + Math.floor(sample(rng) * (max - min + 1));
}

function pick<T>(items: T[], rng: Random): T {
  return items[integer(0, items.length - 1, rng)];
}

function requirePool<T>(items: T[], name: string): T[] {
  if (!items.length)
    throw new EngineError(
      `The True Randomizer ${name} pool has no eligible items. Update the catalog.`,
      'EMPTY_POOL',
    );
  return items;
}

function selection(
  id: string,
  label: string,
  item: Item,
  quantity: number,
  eligible: Item[],
  options: Partial<RevealSelection> = {},
): RevealSelection {
  return {
    id,
    label,
    itemId: item.id,
    quantity,
    eligibleItemIds: eligible.map((entry) => entry.id),
    kind: 'item',
    ...options,
  };
}

/** Fully resolves an unrestricted, usable kit before the shared reveal animation starts. */
export function generateTrueRandomizer(
  catalog: Item[] = CATALOG,
  rng: Random = Math.random,
): Loadout {
  // Reuse the engine's catalog validation, including duplicate IDs and invalid stack data.
  analyzeLoadout({ entries: [], generatedAt: '' }, catalog);
  const usable = catalog.filter(isRandomItemEligible);
  const ammunition = requirePool(
    usable.filter(
      (item) =>
        item.category === 'ammo' &&
        item.ammoType &&
        item.stackSize * TRUE_RANDOMIZER_POLICY.ammoStacks <= 999,
    ),
    'ammunition',
  );
  const weapons = requirePool(
    usable.filter(
      (item) =>
        isRandomWeaponEligible(item) &&
        Number.isSafeInteger(item.maxLevel ?? 4) &&
        (item.maxLevel ?? 4) >= 1 &&
        ammunition.some((ammo) => ammo.ammoType === item.ammoType),
    ),
    'weapon',
  );
  const shields = requirePool(
    usable.filter((item) => item.category === 'shield' && item.shieldClass),
    'shield',
  );
  const augments = requirePool(
    usable.filter(
      (item) =>
        item.category === 'augment' &&
        Number.isSafeInteger(item.capacity) &&
        item.capacity! > 0 &&
        Number.isFinite(item.weightCapacity) &&
        item.weightCapacity! > 0 &&
        shields.some((shield) => item.compatibleShields?.includes(shield.shieldClass!)),
    ),
    'compatible augment',
  );
  const defaults = TRUE_RANDOMIZER_POLICY.defaults.map((configured) => {
    const item = usable.find(
      (entry) => entry.id === configured.itemId && entry.category === 'medical',
    );
    if (!item)
      throw new EngineError(
        `The True Randomizer needs ${configured.itemId} in its default medical supplies.`,
        'EMPTY_POOL',
      );
    return { ...configured, item };
  });
  const medical = requirePool(
    usable.filter(
      (item) => item.category === 'medical' && !['bandage', 'shield-recharger'].includes(item.id),
    ),
    'medical',
  );
  const grenades = requirePool(
    usable.filter((item) => item.category === 'grenade'),
    'grenade',
  );
  const utilities = requirePool(
    usable.filter((item) => item.category === 'utility' || MINES.has(item.id)),
    'utility',
  );
  const supplySlots = [
    { id: 'true-medical', label: 'Medical supplies', items: medical },
    { id: 'true-grenade-1', label: 'Grenade 1', items: grenades },
    { id: 'true-grenade-2', label: 'Grenade 2', items: grenades },
    { id: 'true-utility-1', label: 'Utility 1', items: utilities },
    { id: 'true-utility-2', label: 'Utility 2', items: utilities },
  ];

  // Decide once: capacity retries must not turn a two-weapon roll into a one-weapon roll.
  const includeSecondWeapon = sample(rng) < TRUE_RANDOMIZER_POLICY.secondWeaponChance;
  for (let attempt = 0; attempt < TRUE_RANDOMIZER_POLICY.maxAttempts; attempt++) {
    const selectedWeapons = [pick(weapons, rng)];
    if (includeSecondWeapon) {
      const alternatives = weapons.filter((item) => item.id !== selectedWeapons[0].id);
      selectedWeapons.push(pick(alternatives.length ? alternatives : weapons, rng));
    }
    const augment = pick(augments, rng);
    const compatibleShields = shields.filter((shield) =>
      augment.compatibleShields!.includes(shield.shieldClass!),
    );
    const shield = pick(compatibleShields, rng);
    const entries: LoadoutEntry[] = [];
    const reveals: RevealSelection[] = [];
    for (const [index, weapon] of selectedWeapons.entries()) {
      const level = integer(1, Math.min(4, weapon.maxLevel ?? 4), rng);
      const attachments = rollPaidAttachments(
        weapon,
        catalog,
        TRUE_RANDOMIZER_POLICY.attachments,
        rng,
      );
      entries.push({ itemId: weapon.id, quantity: 1, level, attachments: attachments.attachments });
      const eligible =
        index === 0 ? weapons : weapons.filter((item) => item.id !== selectedWeapons[0].id);
      reveals.push(
        selection(
          index === 0 ? 'true-weapon' : 'true-secondary-weapon',
          index === 0 ? 'Weapon' : 'Secondary weapon',
          weapon,
          1,
          eligible.length ? eligible : weapons,
          { level },
        ),
        ...attachments.reveals.map((reveal) => ({
          ...reveal,
          id: `true-weapon-${index}-${reveal.id}`,
        })),
      );
    }
    entries.push({ itemId: augment.id, quantity: 1 }, { itemId: shield.id, quantity: 1 });
    reveals.push(
      selection('true-augment', 'Augment', augment, 1, augments),
      selection('true-shield', 'Shield', shield, 1, compatibleShields),
    );
    for (const configured of defaults) {
      const quantity = integer(configured.min, configured.max, rng);
      entries.push({ itemId: configured.item.id, quantity });
      reveals.push(
        selection(
          `true-default-${configured.item.id}`,
          configured.item.name,
          configured.item,
          quantity,
          [configured.item],
          { isDefault: true },
        ),
      );
    }
    let complete = true;
    for (const slot of supplySlots) {
      const eligible = slot.items.filter(
        (item) =>
          !(
            (item.stackSize === 1 || item.id === 'vita-shot') &&
            entries.some((entry) => entry.itemId === item.id)
          ),
      );
      if (!eligible.length) {
        complete = false;
        break;
      }
      const item = pick(eligible, rng);
      const range =
        TRUE_RANDOMIZER_POLICY.quantityRanges[item.id] ?? TRUE_RANDOMIZER_POLICY.supplies;
      const quantity =
        item.stackSize === 1 || item.id === 'vita-shot' ? 1 : integer(range.min, range.max, rng);
      entries.push({ itemId: item.id, quantity });
      reveals.push(selection(slot.id, slot.label, item, quantity, eligible));
    }
    if (!complete) continue;
    for (const [index, weapon] of selectedWeapons.entries()) {
      const ammoPool = ammunition.filter((item) => item.ammoType === weapon.ammoType);
      const ammo = pick(ammoPool, rng);
      const quantity = ammo.stackSize * TRUE_RANDOMIZER_POLICY.ammoStacks;
      const existing = entries.find((entry) => entry.itemId === ammo.id);
      if (existing) existing.quantity += quantity;
      else entries.push({ itemId: ammo.id, quantity });
      reveals.push(
        selection(
          index === 0 ? 'true-ammunition' : 'true-secondary-ammunition',
          'Ammunition',
          ammo,
          quantity,
          ammoPool,
        ),
      );
    }
    const result: Loadout = {
      mode: 'true-randomizer',
      entries,
      reveals,
      generatedAt: new Date().toISOString(),
    };
    if (!analyzeLoadout(result, catalog).warnings.length) return result;
  }
  throw new EngineError(
    'No complete True Randomizer kit fits the compatible equipment and inventory limits. Update the catalog or supply quantities.',
    'NO_COMPATIBLE_KIT',
  );
}
