import { z } from 'zod';
import type { Item, Rarity } from '../types';
import { catalogItemSchema } from './catalog';

export const upstreamItemSchema = z
  .object({
    id: z.string().min(1).max(200),
    name: z.string().min(1).max(500),
    description: z.string().nullable().optional(),
    rarity: z.string().nullable().optional(),
    icon: z.string().nullable().optional(),
    value: z.number().finite().min(0).nullable().optional(),
    stat_block: z.record(z.string(), z.unknown()).nullable().optional(),
    updated_at: z.string().nullable().optional(),
  })
  .passthrough();
export const upstreamPageSchema = z
  .object({
    data: z.array(upstreamItemSchema).max(1000),
    pagination: z
      .object({
        page: z.number().int().positive(),
        totalPages: z.number().int().positive().max(20),
        hasNextPage: z.boolean(),
      })
      .passthrough(),
  })
  .passthrough();
export type UpstreamItem = z.infer<typeof upstreamItemSchema>;

/** Curated IDs and compatibility rules survive refreshes. Unreviewed items stay in the raw cache. */
export function mergeUpstreamItem(local: Item, upstream: UpstreamItem): Item {
  const result = { ...local };
  const rarities: Record<string, Rarity> = {
    Common: 'common',
    Uncommon: 'green',
    Rare: 'blue',
    Epic: 'pink',
    Legendary: 'legendary',
  };
  if (upstream.rarity && rarities[upstream.rarity]) result.rarity = rarities[upstream.rarity];
  if (typeof upstream.value === 'number') result.value = upstream.value;
  const stats = upstream.stat_block ?? {};
  if (typeof stats.weight === 'number' && Number.isFinite(stats.weight) && stats.weight >= 0)
    result.weight = stats.weight;
  if (
    typeof stats.stackSize === 'number' &&
    Number.isInteger(stats.stackSize) &&
    stats.stackSize > 0
  )
    result.stackSize = stats.stackSize;
  if (upstream.icon) {
    try {
      const url = new URL(upstream.icon);
      if (url.protocol === 'https:' && url.hostname === 'static.metaforge.app')
        result.image = url.href;
    } catch {
      /* preserve reviewed artwork */
    }
  }
  if (upstream.updated_at && Number.isFinite(Date.parse(upstream.updated_at)))
    result.updatedAt = new Date(upstream.updated_at).toISOString();
  return catalogItemSchema.parse(result);
}

export function upstreamIdForItem(item: Item): string | null {
  try {
    const url = new URL(item.source);
    if (url.hostname !== 'metaforge.app' || !url.pathname.startsWith('/arc-raiders/database/item/'))
      return null;
    return decodeURIComponent(url.pathname.split('/').filter(Boolean).at(-1) ?? '') || null;
  } catch {
    return null;
  }
}
