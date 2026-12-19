import {
  CATALOG,
  KIT_DEFINITIONS,
  isBannedWeapon,
  isPaidPoolItemEligible,
  isRandomItemEligible,
} from './catalog';
import { canEquipAttachment, weaponAttachmentSlots } from './weapon-attachments';
import type {
  AttachmentPolicy,
  Item,
  KitDefinition,
  KitPool,
  KitTier,
  Loadout,
  LoadoutAnalysis,
  LoadoutEntry,
  PresetSlot,
  RandomizerPreset,
  Rarity,
  RevealSelection,
} from './types';

export class EngineError extends Error {
  constructor(
    message: string,
    public readonly code = 'INVALID_CONFIGURATION',
  ) {
    super(message);
    this.name = 'EngineError';
  }
}

type Random = () => number;
const EQUIPPED = new Set(['weapon', 'augment', 'shield']);
const MAX_QUANTITY = 999;
const RARITIES: Rarity[] = ['common', 'green', 'blue', 'pink', 'legendary'];
const ATTACHMENT_CAP: Record<KitTier, Rarity> = { green: 'common', blue: 'green', pink: 'blue' };
const LABELS = {
  weapon: 'Weapon',
  augment: 'Augment',
  shield: 'Shield',
  ammo: 'Ammunition',
  medical: 'Medical supplies',
  grenade: 'Grenade',
  utility: 'Utility',
  random: 'Random item',
  attachment: 'Attachment',
};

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
function pick<T>(pool: T[], rng: Random): T {
  if (!pool.length)
    throw new EngineError(
      'An eligible item pool is empty. Add an item or change its filters.',
      'EMPTY_POOL',
    );
  return pool[integer(0, pool.length - 1, rng)];
}
function pickWeighted(
  items: Item[],
  weights: Record<string, number> | undefined,
  rng: Random,
): Item {
  if (!weights) return pick(items, rng);
  const total = items.reduce((sum, item) => sum + (weights[item.id] ?? 1), 0);
  let ticket = sample(rng) * total;
  for (const item of items) {
    ticket -= weights[item.id] ?? 1;
    if (ticket < 0) return item;
  }
  return items[items.length - 1];
}
function shuffled<T>(pool: T[], rng: Random): T[] {
  const result = [...pool];
  for (let i = result.length - 1; i > 0; i--) {
    const j = integer(0, i, rng);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
function weightedOrder(
  items: Item[],
  weights: Record<string, number> | undefined,
  rng: Random,
): Item[] {
  if (!weights) return shuffled(items, rng);
  const remaining = [...items];
  const ordered: Item[] = [];
  while (remaining.length) {
    const chosen = pickWeighted(remaining, weights, rng);
    ordered.push(chosen);
    remaining.splice(remaining.indexOf(chosen), 1);
  }
  return ordered;
}
function bounds(min: number, max: number, label: string, lower = 1): void {
  if (
    !Number.isSafeInteger(min) ||
    !Number.isSafeInteger(max) ||
    min < lower ||
    max < min ||
    max > MAX_QUANTITY
  ) {
    throw new EngineError(
      `${label}: quantities must be whole numbers from ${lower} to ${MAX_QUANTITY}, with minimum no greater than maximum.`,
    );
  }
}
function indexCatalog(catalog: Item[]): Map<string, Item> {
  const result = new Map<string, Item>();
  for (const item of catalog) {
    if (result.has(item.id)) throw new EngineError(`Duplicate catalog identifier: ${item.id}.`);
    if (
      !Number.isSafeInteger(item.stackSize) ||
      item.stackSize < 1 ||
      !Number.isFinite(item.weight) ||
      item.weight < 0 ||
      !Number.isFinite(item.value) ||
      item.value < 0
    ) {
      throw new EngineError(`Catalog statistics are invalid for ${item.name}.`);
    }
    result.set(item.id, item);
  }
  return result;
}

/** Roll each documented hardpoint independently; rarity weights are per tier,
 * not per item, so adding more blue items never raises blue's probability. */
export function rollPaidAttachments(
  weapon: Item,
  catalog: Item[],
  policy: AttachmentPolicy,
  rng: Random = Math.random,
): { attachments: string[]; reveals: RevealSelection[] } {
  if (
    !RARITIES.includes(policy.maxRarity) ||
    !Number.isFinite(policy.chance) ||
    policy.chance < 0 ||
    policy.chance > 1 ||
    !policy.weights ||
    typeof policy.weights !== 'object' ||
    Array.isArray(policy.weights)
  )
    throw new EngineError(
      'Attachment chance must be from zero to one, with a valid maximum rarity and rarity weights.',
    );
  for (const [rarity, weight] of Object.entries(policy.weights)) {
    if (
      (!RARITIES.includes(rarity as Rarity) && rarity !== 'none') ||
      !Number.isFinite(weight) ||
      weight! < 0
    )
      throw new EngineError('Attachment rarity weights must be non-negative finite numbers.');
  }
  const attachments: string[] = [];
  const reveals: RevealSelection[] = [];
  for (const hardpoint of weaponAttachmentSlots(weapon)) {
    const eligible = catalog.filter(
      (item) =>
        item.category === 'attachment' &&
        item.attachmentSlot === hardpoint &&
        canEquipAttachment(weapon, item) &&
        RARITIES.indexOf(item.rarity) <= RARITIES.indexOf(policy.maxRarity) &&
        (policy.weights[item.rarity] ?? 0) > 0,
    );
    const groups = [
      { rarity: 'none' as const, weight: policy.weights.none ?? 0, items: [] as Item[] },
      ...RARITIES.map((rarity) => ({
        rarity,
        weight: policy.weights[rarity] ?? 0,
        items: eligible.filter((item) => item.rarity === rarity),
      })).filter((group) => group.items.length > 0),
    ].filter((group) => group.weight > 0);
    let chosen: Item | undefined;
    const totalWeight = groups.reduce((total, group) => total + group.weight, 0);
    if (eligible.length && policy.chance > 0 && sample(rng) < policy.chance && totalWeight > 0) {
      let ticket = sample(rng) * totalWeight;
      for (const group of groups) {
        if (ticket < group.weight) {
          if (group.items.length) chosen = pick(group.items, rng);
          break;
        }
        ticket -= group.weight;
      }
    }
    if (chosen) attachments.push(chosen.id);
    reveals.push({
      id: `attachment-${weapon.id}-${hardpoint}`,
      label: `${hardpoint[0].toUpperCase()}${hardpoint.slice(1)} attachment`,
      ...(chosen ? { itemId: chosen.id } : {}),
      quantity: chosen ? 1 : 0,
      eligibleItemIds: eligible.map((item) => item.id),
      fixed: !eligible.length || policy.chance === 0,
      kind: 'attachment',
      weaponId: weapon.id,
      attachmentSlot: hardpoint,
    });
  }
  return { attachments, reveals };
}

/**
 * Equipment uses dedicated slots: two weapons, one augment, one shield. All
 * carried supplies are conservatively assigned to backpack slots; quick-use,
 * safe-pocket and specialty slots never inflate the available budget.
 * Quantities are totals: ceil(total / stackSize) is the occupied stack count.
 */
export function analyzeLoadout(loadout: Loadout, catalog: Item[] = CATALOG): LoadoutAnalysis {
  const byId = indexCatalog(catalog);
  const warnings: string[] = [];
  const active = loadout.entries.filter((entry) => entry.quantity > 0);
  const augments = active.filter((entry) => byId.get(entry.itemId)?.category === 'augment');
  const shields = active.filter((entry) => byId.get(entry.itemId)?.category === 'shield');
  const weapons = active.filter((entry) => byId.get(entry.itemId)?.category === 'weapon');
  const augment = augments[0] && byId.get(augments[0].itemId);
  const capacity = augment?.capacity ?? 14;
  const weightCapacity = augment?.weightCapacity ?? 35;
  if (!augment && active.length)
    warnings.push(
      'No augment equipped. Using the Free Loadout budget of 14 backpack slots and 35 kg.',
    );
  if (augments.reduce((sum, entry) => sum + entry.quantity, 0) > 1)
    warnings.push('Only one augment can be equipped. Extra augments occupy backpack slots.');
  if (shields.reduce((sum, entry) => sum + entry.quantity, 0) > 1)
    warnings.push('Only one shield can be equipped. Extra shields occupy backpack slots.');
  if (weapons.reduce((sum, entry) => sum + entry.quantity, 0) > 2)
    warnings.push('Only two weapons can be equipped. Extra weapons occupy backpack slots.');
  let weight = 0;
  let totalValue = 0;
  let slotsUsed = 0;
  const equippedBudget = { weapon: 2, augment: 1, shield: 1 };
  const inventory = new Map<string, number>();

  for (const entry of loadout.entries) {
    const item = byId.get(entry.itemId);
    if (!item) {
      warnings.push(`Unknown item: ${entry.itemId}. Re-select it from the catalog.`);
      continue;
    }
    if (
      !Number.isSafeInteger(entry.quantity) ||
      entry.quantity < 1 ||
      entry.quantity > MAX_QUANTITY
    ) {
      warnings.push(`${item.name}: quantity must be a whole number from 1 to ${MAX_QUANTITY}.`);
      if (!Number.isFinite(entry.quantity) || entry.quantity <= 0) continue;
    }
    const quantity = entry.quantity;
    weight += item.weight * quantity;
    // Base catalog sell value; upgrades are a transparent estimate until variants are refreshed.
    totalValue +=
      item.value *
      quantity *
      (item.category === 'weapon' ? 1 + Math.max(0, (entry.level ?? 1) - 1) * 0.35 : 1);
    let carried = quantity;
    if (EQUIPPED.has(item.category)) {
      const category = item.category as keyof typeof equippedBudget;
      const equipped = Math.min(equippedBudget[category], carried);
      equippedBudget[category] -= equipped;
      carried -= equipped;
    }
    if (carried > 0) inventory.set(item.id, (inventory.get(item.id) ?? 0) + carried);
    if (
      item.category === 'shield' &&
      (!item.shieldClass || !(augment?.compatibleShields ?? ['light']).includes(item.shieldClass))
    ) {
      warnings.push(`${item.name} is incompatible with ${augment?.name ?? 'the default augment'}.`);
    }
    if (
      item.category === 'ammo' &&
      !weapons.some((weapon) => byId.get(weapon.itemId)?.ammoType === item.ammoType)
    ) {
      warnings.push(`${item.name} does not match an equipped weapon's ammunition type.`);
    }
    if (item.category === 'weapon') {
      const level = entry.level ?? 1;
      if (!Number.isSafeInteger(level) || level < 1 || level > (item.maxLevel ?? 4))
        warnings.push(`${item.name}: choose an upgrade level from 1 to ${item.maxLevel ?? 4}.`);
      if (
        item.ammoType &&
        !active.some(
          (ammo) =>
            byId.get(ammo.itemId)?.category === 'ammo' &&
            byId.get(ammo.itemId)?.ammoType === item.ammoType,
        )
      ) {
        warnings.push(`${item.name} has no matching ${item.ammoType} ammunition.`);
      }
      const occupied = new Set<string>();
      for (const attachmentId of entry.attachments ?? []) {
        const attachment = byId.get(attachmentId);
        if (!attachment || attachment.category !== 'attachment') {
          warnings.push(`Unknown attachment: ${attachmentId}.`);
          continue;
        }
        weight += attachment.weight * quantity;
        totalValue += attachment.value * quantity;
        if (!attachment.compatibleWeapons)
          warnings.push(
            `${attachment.name}: weapon compatibility is unverified in this catalog snapshot. Check the game before equipping.`,
          );
        if (attachment.compatibleWeapons && !canEquipAttachment(item, attachment))
          warnings.push(`${attachment.name} is incompatible with ${item.name}.`);
        if (attachment.attachmentSlot && occupied.has(attachment.attachmentSlot))
          warnings.push(
            `${item.name} has multiple attachments in its ${attachment.attachmentSlot} slot.`,
          );
        if (attachment.attachmentSlot) occupied.add(attachment.attachmentSlot);
      }
    } else if (entry.attachments?.length)
      warnings.push(`Attachments can only be mounted on weapons (${item.name}).`);
  }
  for (const [id, quantity] of inventory)
    slotsUsed += Math.ceil(quantity / byId.get(id)!.stackSize);
  weight = Math.round(weight * 1000) / 1000;
  totalValue = Math.round(totalValue);
  if (slotsUsed > capacity)
    warnings.push(`Backpack capacity exceeded: ${slotsUsed} of ${capacity} slots used.`);
  if (weight > weightCapacity)
    warnings.push(`Weight capacity exceeded: ${weight.toFixed(1)} of ${weightCapacity} kg used.`);
  return {
    slotsUsed,
    capacity,
    weight,
    weightCapacity,
    totalValue,
    warnings: [...new Set(warnings)],
  };
}

/**
 * Resolve the complete paid kit before any presentation/animation. No existing
 * result or locked slots are accepted. Ammo pool bounds denote full stacks;
 * all other pool bounds denote item totals.
 */
export function generatePaidKit(
  tier: KitTier,
  catalog: Item[] = CATALOG,
  definitions: Record<KitTier, KitDefinition> = KIT_DEFINITIONS,
  rng: Random = Math.random,
): Loadout {
  const byId = indexCatalog(catalog);
  const definition = definitions[tier];
  if (!definition || definition.tier !== tier)
    throw new EngineError('This paid-kit definition is unavailable.', 'EMPTY_POOL');
  if (definition.pools.length > 32)
    throw new EngineError('A paid kit may contain at most 32 configured pools.');
  for (const category of ['weapon', 'augment', 'shield'] as const) {
    const pools = definition.pools.filter((pool) => pool.category === category);
    if (pools.length !== 1 || pools[0].min !== 1 || pools[0].max !== 1)
      throw new EngineError(
        `Paid kits require exactly one ${category}, with quantity fixed at one.`,
      );
  }
  for (const category of ['ammo', 'medical', 'grenade', 'utility'] as const) {
    if (!definition.pools.some((pool) => pool.category === category))
      throw new EngineError(`Paid kits need a ${category} pool.`);
  }
  const eligible = definition.pools.map((pool, poolIndex) => {
    bounds(pool.min, pool.max, `${pool.category} pool`);
    for (const cap of Object.values(pool.quantityCaps ?? {}))
      bounds(cap, cap, `${pool.category} per-item quantity cap`);
    for (const range of Object.values(pool.quantityRanges ?? {}))
      bounds(range.min, range.max, `${pool.category} per-item quantity range`);
    if (pool.itemWeights !== undefined) {
      if (
        !pool.itemWeights ||
        typeof pool.itemWeights !== 'object' ||
        Array.isArray(pool.itemWeights) ||
        Object.values(pool.itemWeights).some((weight) => !Number.isFinite(weight) || weight < 0)
      )
        throw new EngineError('Item weights must be non-negative finite numbers.');
    }
    const items = [...new Set(pool.itemIds)]
      .map((id) => byId.get(id))
      .filter(
        (item): item is Item =>
          !!item &&
          isPaidPoolItemEligible(item, pool.category, tier) &&
          (pool.itemWeights?.[item.id] ?? 1) > 0,
      );
    if (!Number.isFinite(items.reduce((sum, item) => sum + (pool.itemWeights?.[item.id] ?? 1), 0)))
      throw new EngineError('The total supply item weight must be finite.');
    if (!items.length)
      throw new EngineError(
        `The ${tier} ${pool.category} pool has no eligible items. Update its catalog or kit configuration.`,
        'EMPTY_POOL',
      );
    return { ...pool, items, poolIndex };
  });
  const weaponPool = eligible.find((pool) => pool.category === 'weapon')!;
  const augmentPool = eligible.find((pool) => pool.category === 'augment')!;
  const shieldPool = eligible.find((pool) => pool.category === 'shield')!;
  const supplies = eligible.filter((pool) => !EQUIPPED.has(pool.category));
  const configuredPolicy = definition.attachmentPolicy ?? {
    maxRarity: 'common' as const,
    chance: 0,
    weights: { none: 1 },
  };
  const attachmentPolicy = {
    ...configuredPolicy,
    maxRarity: RARITIES.includes(configuredPolicy.maxRarity)
      ? RARITIES[
          Math.min(
            RARITIES.indexOf(configuredPolicy.maxRarity),
            RARITIES.indexOf(ATTACHMENT_CAP[tier]),
          )
        ]
      : configuredPolicy.maxRarity,
  };
  const revealFor = (
    pool: typeof weaponPool,
    item: Item,
    quantity: number,
    candidates: Item[],
    min: number,
    max: number,
  ): RevealSelection => ({
    id: `pool-${pool.poolIndex}`,
    label:
      pool.label ??
      (candidates.length === 1 && !EQUIPPED.has(item.category) ? item.name : LABELS[pool.category]),
    itemId: item.id,
    quantity,
    eligibleItemIds: candidates.map((candidate) => candidate.id),
    ...(item.category === 'weapon' ? { level: 1 } : {}),
    fixed: candidates.length === 1 && min === max,
    kind: 'item',
    isDefault: pool.isDefault ?? false,
  });
  const remainingSupply = (item: Item, category: KitPool['category'], entries: LoadoutEntry[]) => {
    const totalCap =
      item.id === 'vita-shot' ||
      (item.stackSize === 1 && (tier === 'pink' || category === 'random'))
        ? 1
        : MAX_QUANTITY;
    return (
      totalCap -
      entries.reduce((sum, entry) => sum + (entry.itemId === item.id ? entry.quantity : 0), 0)
    );
  };
  let attempts = 0;
  for (const weapon of weightedOrder(weaponPool.items, weaponPool.itemWeights, rng)) {
    for (const augment of weightedOrder(augmentPool.items, augmentPool.itemWeights, rng)) {
      if (
        !Number.isSafeInteger(augment.capacity) ||
        augment.capacity! < 0 ||
        !Number.isFinite(augment.weightCapacity) ||
        augment.weightCapacity! < 0
      )
        continue;
      // Epic grants light shields only to augments that cannot equip a larger shield.
      const requiresLightShield =
        !!augment.compatibleShields?.length &&
        augment.compatibleShields.every((shieldClass) => shieldClass === 'light');
      const compatibleShields = shieldPool.items.filter(
        (shield) =>
          shield.shieldClass &&
          augment.compatibleShields?.includes(shield.shieldClass) &&
          (tier !== 'green' || shield.shieldClass === 'light') &&
          (tier !== 'pink' ||
            (requiresLightShield
              ? shield.shieldClass === 'light'
              : shield.shieldClass !== 'light')),
      );
      for (const shield of weightedOrder(compatibleShields, shieldPool.itemWeights, rng)) {
        for (let variation = 0; variation < 4; variation++) {
          if (++attempts > 512) break;
          const rolledAttachments = rollPaidAttachments(weapon, catalog, attachmentPolicy, rng);
          const entries: LoadoutEntry[] = [
            {
              itemId: weapon.id,
              quantity: 1,
              level: 1,
              attachments: rolledAttachments.attachments,
            },
            { itemId: augment.id, quantity: 1 },
            { itemId: shield.id, quantity: 1 },
          ];
          const entryReveals: RevealSelection[] = [
            revealFor(weaponPool, weapon, 1, weaponPool.items, 1, 1),
            revealFor(augmentPool, augment, 1, augmentPool.items, 1, 1),
            revealFor(shieldPool, shield, 1, compatibleShields, 1, 1),
          ];
          const minimums: number[] = [1, 1, 1];
          let possible = true;
          for (const pool of supplies) {
            // Shared caps also apply across ordinary and bonus supply slots.
            const items = pool.items.filter(
              (item) =>
                (pool.category !== 'ammo' || item.ammoType === weapon.ammoType) &&
                remainingSupply(item, pool.category, entries) > 0,
            );
            if (!items.length) {
              possible = false;
              break;
            }
            const item = pickWeighted(items, pool.itemWeights, rng);
            const multiplier = pool.category === 'ammo' ? item.stackSize : 1;
            const cap = Math.min(
              pool.quantityCaps?.[item.id] ?? MAX_QUANTITY,
              remainingSupply(item, pool.category, entries),
            );
            const range = pool.quantityRanges?.[item.id] ?? pool;
            const minimum = Math.min(range.min, cap);
            const maximum = Math.min(range.max, cap);
            const quantity = integer(minimum, maximum, rng) * multiplier;
            if (quantity > MAX_QUANTITY)
              throw new EngineError(`${item.name}: configured quantity exceeds ${MAX_QUANTITY}.`);
            entries.push({ itemId: item.id, quantity });
            entryReveals.push(revealFor(pool, item, quantity, items, minimum, maximum));
            minimums.push(minimum * multiplier);
          }
          if (!possible) continue;
          // Green policy always includes normal bandages and a second medical item.
          if (
            tier === 'green' &&
            (!entries.some((entry) => entry.itemId === 'bandage') ||
              !entries.some(
                (entry) =>
                  byId.get(entry.itemId)?.category === 'medical' && entry.itemId !== 'bandage',
              ))
          )
            continue;
          const result: Loadout = {
            entries,
            tier,
            generatedAt: new Date().toISOString(),
            reveals: [entryReveals[0], ...rolledAttachments.reveals, ...entryReveals.slice(1)],
          };
          if (!analyzeLoadout(result, catalog).warnings.length) return result;
          // If the random supply totals overflow, decrease only to configured
          // minima. A required category is never silently removed.
          for (let i = entries.length - 1; i >= 3; i--) {
            entries[i].quantity = minimums[i];
            entryReveals[i].quantity = minimums[i];
            if (!analyzeLoadout(result, catalog).warnings.length) return result;
          }
        }
      }
    }
  }
  throw new EngineError(
    'No complete kit fits the configured compatibility, ammunition and capacity rules. Update the pools or lower their minimum quantities.',
    'NO_COMPATIBLE_KIT',
  );
}

/** Custom generation preserves experiments: compatibility/capacity are warnings. */
export function generateCustom(
  preset: RandomizerPreset,
  catalog: Item[] = CATALOG,
  rng: Random = Math.random,
): Loadout {
  const byId = indexCatalog(catalog);
  if (!Array.isArray(preset.slots) || !preset.slots.length)
    throw new EngineError('Add at least one slot to your randomizer.', 'EMPTY_POOL');
  if (preset.slots.length > 64) throw new EngineError('A randomizer may contain at most 64 slots.');
  const ids = new Set<string>();
  const entries: LoadoutEntry[] = [];
  const reveals: RevealSelection[] = [];
  for (const slot of preset.slots) {
    if (ids.has(slot.id)) throw new EngineError('Randomizer slot identifiers must be unique.');
    ids.add(slot.id);
    validateSlot(slot);
    if (
      slot.fixedItemId &&
      byId.get(slot.fixedItemId) &&
      isBannedWeapon(byId.get(slot.fixedItemId)!)
    )
      throw new EngineError(
        'Hullcracker is excluded from all randomizer weapon pools, including fixed weapon selections.',
        'BANNED_WEAPON',
      );
    const candidates = (slot.fixedItemId ? [slot.fixedItemId] : [...new Set(slot.pool)])
      .map((id) => byId.get(id))
      .filter(
        (item): item is Item =>
          !!item &&
          item.category === slot.category &&
          isRandomItemEligible(item) &&
          !isBannedWeapon(item),
      );
    const requestedMaximum = slot.levelMax ?? slot.levelMin ?? 1;
    const pool = candidates.filter(
      (item) => item.category !== 'weapon' || (item.maxLevel ?? 4) >= requestedMaximum,
    );
    const reveal: RevealSelection = {
      id: slot.id,
      label: LABELS[slot.category],
      quantity: 0,
      eligibleItemIds: pool.map((item) => item.id),
      fixed:
        !slot.optional &&
        pool.length === 1 &&
        slot.min === slot.max &&
        (slot.levelMin ?? 1) === (slot.levelMax ?? slot.levelMin ?? 1),
      kind: 'item',
    };
    if (!pool.length) {
      if (slot.optional && !slot.fixedItemId) {
        reveals.push(reveal);
        continue;
      }
      if (candidates.length && slot.category === 'weapon')
        throw new EngineError(
          `No weapon in this slot supports upgrade levels through ${requestedMaximum}. Adjust its level range or eligible pool.`,
        );
      throw new EngineError(
        `The ${slot.category} slot has no eligible items. Add an item, or make this slot optional.`,
        'EMPTY_POOL',
      );
    }
    if (slot.optional && sample(rng) < 0.5) {
      reveals.push(reveal);
      continue;
    }
    const item = pick(pool, rng);
    const quantity = integer(slot.min, slot.max, rng);
    if (!quantity) {
      reveals.push(reveal);
      continue;
    }
    reveal.itemId = item.id;
    reveal.quantity = quantity;
    reveals.push(reveal);
    const entry: LoadoutEntry = { itemId: item.id, quantity };
    if (item.category === 'weapon') {
      const min = slot.levelMin ?? 1;
      const max = slot.levelMax ?? min;
      if (max > (item.maxLevel ?? 4))
        throw new EngineError(
          `${item.name} supports upgrade levels 1–${item.maxLevel ?? 4}. Adjust this slot's level range.`,
        );
      entry.level = integer(min, max, rng);
      reveal.level = entry.level;
      const requestedAttachments = [...new Set(slot.attachments ?? [])];
      for (const id of requestedAttachments)
        if (byId.get(id)?.category !== 'attachment')
          throw new EngineError(`Unknown attachment in ${item.name}'s slot: ${id}.`);
      const occupied = new Set<string>();
      entry.attachments = requestedAttachments.filter((id) => {
        const attachment = byId.get(id)!;
        if (!canEquipAttachment(item, attachment) || occupied.has(attachment.attachmentSlot!))
          return false;
        occupied.add(attachment.attachmentSlot!);
        return true;
      });
      for (const [index, id] of entry.attachments.entries())
        reveals.push({
          id: `${slot.id}-attachment-${index}`,
          label: `${byId.get(id)?.attachmentSlot ?? 'Fixed'} attachment`,
          itemId: id,
          quantity: 1,
          eligibleItemIds: [id],
          fixed: true,
          kind: 'attachment',
          weaponId: item.id,
          attachmentSlot: byId.get(id)?.attachmentSlot,
        });
    } else if (slot.attachments?.length)
      throw new EngineError('Only weapon slots can mount attachments.');
    entries.push(entry);
  }
  return { entries, generatedAt: new Date().toISOString(), reveals };
}

function validateSlot(slot: PresetSlot): void {
  bounds(slot.min, slot.max, `${slot.category} slot`, 0);
  bounds(slot.levelMin ?? 1, slot.levelMax ?? slot.levelMin ?? 1, 'Upgrade level');
  if ((slot.levelMax ?? slot.levelMin ?? 1) > 4)
    throw new EngineError('Upgrade levels must be from 1 to 4.');
  if ((slot.attachments?.length ?? 0) > 64)
    throw new EngineError('A weapon slot may contain at most 64 attachments.');
}
