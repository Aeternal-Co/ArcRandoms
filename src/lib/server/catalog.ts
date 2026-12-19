import { z } from 'zod';
import { CATALOG, KIT_DEFINITIONS } from '../catalog';
import type { Item, KitDefinition, KitTier } from '../types';
import { databaseConfigured, getPool } from './db';

const raritySchema = z.enum(['common', 'green', 'blue', 'pink', 'legendary']);
export const catalogItemSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  category: z.enum([
    'weapon',
    'augment',
    'shield',
    'ammo',
    'medical',
    'grenade',
    'utility',
    'attachment',
  ]),
  rarity: raritySchema,
  description: z.string(),
  value: z.number().finite().min(0),
  weight: z.number().finite().min(0),
  stackSize: z.number().int().min(1),
  image: z.string().optional(),
  ammoType: z.string().optional(),
  shieldClass: z.enum(['light', 'medium', 'heavy']).optional(),
  compatibleShields: z.array(z.enum(['light', 'medium', 'heavy'])).optional(),
  compatibleWeapons: z.array(z.string()).optional(),
  attachmentSlot: z.string().optional(),
  attachmentSlots: z.array(z.string()).optional(),
  capacity: z.number().int().positive().optional(),
  weightCapacity: z.number().positive().optional(),
  maxLevel: z.number().int().min(1).max(4).optional(),
  source: z.string(),
  updatedAt: z.string(),
});
const quantityCapsSchema = z.record(z.string(), z.number().int().positive().max(999));
const itemWeightsSchema = z.record(z.string(), z.number().finite().nonnegative());
const quantityRangesSchema = z.record(
  z.string(),
  z
    .object({
      min: z.number().int().positive().max(999),
      max: z.number().int().positive().max(999),
    })
    .refine((range) => range.max >= range.min),
);
const poolSchema = z
  .object({
    category: catalogItemSchema.shape.category.or(z.literal('random')),
    label: z.string().trim().min(1).max(60).optional(),
    itemIds: z.array(z.string()),
    min: z.number().int().positive(),
    max: z.number().int().positive(),
    quantityCaps: quantityCapsSchema.optional(),
    quantityRanges: quantityRangesSchema.optional(),
    itemWeights: itemWeightsSchema.optional(),
    isDefault: z.boolean().optional(),
  })
  .refine((pool) => pool.max >= pool.min);
const weightSchema = z.number().finite().nonnegative().optional();
const attachmentPolicySchema = z.object({
  maxRarity: raritySchema,
  chance: z.number().min(0).max(1),
  weights: z
    .object({
      none: weightSchema,
      common: weightSchema,
      green: weightSchema,
      blue: weightSchema,
      pink: weightSchema,
      legendary: weightSchema,
    })
    .strict(),
});
const kitSchema = z.object({
  tier: z.enum(['green', 'blue', 'pink']),
  name: z.string(),
  description: z.string(),
  pools: z.array(poolSchema),
  revision: z.number().int().positive().optional(),
  attachmentPolicy: attachmentPolicySchema.optional(),
});
export interface CachedPoolRow {
  kit_definition_id: string;
  pool_index: number;
  category: string;
  item_id: string;
  minimum_quantity: number;
  maximum_quantity: number;
  metadata?: unknown;
}

/** Refresh reviewed hardpoints without discarding cached values or source timestamps. */
export function restoreCachedItem(data: unknown): Item {
  const cached = catalogItemSchema.parse(data);
  const reviewed = CATALOG.find((item) => item.id === cached.id);
  return {
    ...cached,
    ...(reviewed?.attachmentSlots ? { attachmentSlots: reviewed.attachmentSlots } : {}),
    ...(reviewed?.compatibleWeapons ? { compatibleWeapons: reviewed.compatibleWeapons } : {}),
    ...(reviewed?.attachmentSlot ? { attachmentSlot: reviewed.attachmentSlot } : {}),
  };
}

/** Old paid policies must never silently override the currently reviewed rules. */
export function restoreKitDefinitions(
  definitions: Array<{ id: string; data: unknown }>,
  pools: CachedPoolRow[],
) {
  const kits: Record<KitTier, KitDefinition> = { ...KIT_DEFINITIONS };
  let needsReseed = false;
  for (const row of definitions) {
    const definition = kitSchema.parse(row.data);
    const reviewed = KIT_DEFINITIONS[definition.tier];
    if ((definition.revision ?? 1) < (reviewed.revision ?? 1)) {
      needsReseed = true;
      continue;
    }
    definition.attachmentPolicy ??= reviewed.attachmentPolicy;
    definition.name = reviewed.name;
    const rows = pools.filter((pool) => pool.kit_definition_id === row.id);
    if (rows.length) {
      const groups = new Map<number, KitDefinition['pools'][number]>();
      for (const pool of rows) {
        const metadata = z
          .object({
            label: z.string().trim().min(1).max(60).optional(),
            quantityCaps: quantityCapsSchema.optional(),
            quantityRanges: quantityRangesSchema.optional(),
            itemWeights: itemWeightsSchema.optional(),
            isDefault: z.boolean().optional(),
          })
          .parse(pool.metadata ?? {});
        const group = groups.get(pool.pool_index) ?? {
          category: poolSchema.shape.category.parse(pool.category),
          min: pool.minimum_quantity,
          max: pool.maximum_quantity,
          itemIds: [],
          label: metadata.label ?? definition.pools[pool.pool_index]?.label,
          isDefault: metadata.isDefault ?? definition.pools[pool.pool_index]?.isDefault,
          quantityRanges:
            metadata.quantityRanges ?? definition.pools[pool.pool_index]?.quantityRanges,
          itemWeights: metadata.itemWeights ?? definition.pools[pool.pool_index]?.itemWeights,
          ...((metadata.quantityCaps ?? definition.pools[pool.pool_index]?.quantityCaps)
            ? {
                quantityCaps:
                  metadata.quantityCaps ?? definition.pools[pool.pool_index]?.quantityCaps,
              }
            : {}),
        };
        group.itemIds.push(pool.item_id);
        groups.set(pool.pool_index, group);
      }
      definition.pools = [...groups.values()].map((pool) => poolSchema.parse(pool));
    }
    kits[definition.tier] = definition;
  }
  return { kits, needsReseed };
}

export interface CatalogResult {
  items: Item[];
  kits: Record<KitTier, KitDefinition>;
  source: string;
  updatedAt: string;
  stale: boolean;
}
/** A page view reads our cache, never the upstream API. */
export async function getCatalog(): Promise<CatalogResult> {
  const fallback: CatalogResult = {
    items: CATALOG,
    kits: KIT_DEFINITIONS,
    source: 'local-seed',
    updatedAt: CATALOG.reduce(
      (latest, item) => (item.updatedAt > latest ? item.updatedAt : latest),
      '',
    ),
    stale: false,
  };
  if (!databaseConfigured()) return fallback;
  try {
    const [itemsResult, definitions, pools] = await Promise.all([
      getPool().query<{ data: unknown; cached_at: Date }>(
        'SELECT data, cached_at FROM items ORDER BY name',
      ),
      getPool().query<{ id: string; data: unknown }>('SELECT id, data FROM kit_definitions'),
      getPool().query<CachedPoolRow>(
        'SELECT kit_definition_id, pool_index, category, item_id, minimum_quantity, maximum_quantity, metadata FROM kit_pools ORDER BY pool_index, item_id',
      ),
    ]);
    if (!itemsResult.rows.length) return { ...fallback, stale: true };
    const items = itemsResult.rows.map((row) => restoreCachedItem(row.data));
    const restored = restoreKitDefinitions(definitions.rows, pools.rows);
    const updatedAt = new Date(
      Math.max(...itemsResult.rows.map((row) => new Date(row.cached_at).getTime())),
    ).toISOString();
    return {
      items,
      kits: restored.kits,
      source: 'postgresql-cache',
      updatedAt,
      stale:
        restored.needsReseed ||
        Date.now() - new Date(updatedAt).getTime() > 7 * 24 * 60 * 60 * 1000,
    };
  } catch {
    console.warn('Catalog cache unavailable; serving bundled reviewed catalog.');
    return { ...fallback, stale: true };
  }
}
