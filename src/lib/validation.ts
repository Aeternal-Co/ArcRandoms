import { z } from 'zod';
import { CATALOG, isRandomItemEligible } from './catalog';
import type { Item, RandomizerPreset } from './types';

const id = z
  .string()
  .min(1)
  .max(120)
  .regex(/^[a-zA-Z0-9_:\-]+$/);
const quantity = z.number().int().min(1).max(999);
const level = z.number().int().min(1).max(4);
const slotSchema = z
  .object({
    id,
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
    pool: z.array(id).max(500),
    fixedItemId: id.optional(),
    min: quantity,
    max: quantity,
    optional: z.boolean(),
    levelMin: level.optional(),
    levelMax: level.optional(),
    attachments: z.array(id).max(64).optional(),
  })
  .strict()
  .refine((slot) => slot.min <= slot.max, { message: 'Minimum quantity must not exceed maximum.' })
  .refine((slot) => (slot.levelMin ?? 1) <= (slot.levelMax ?? slot.levelMin ?? 1), {
    message: 'Minimum level must not exceed maximum.',
  });

/** Pure schemas are safe to use when restoring a browser draft. */
export const presetSchema = z.object({ slots: z.array(slotSchema).max(64) }).strict();
const reusablePresetSchema = presetSchema.refine((preset) => preset.slots.length > 0, {
  message: 'Add at least one randomizer slot.',
});
export const savedCreateSchema = z
  .object({
    kind: z.literal('preset'),
    name: z.string().trim().min(1).max(80),
    data: reusablePresetSchema,
  })
  .strict();
export const savedUpdateSchema = z
  .object({
    kind: z.literal('preset'),
    name: z.string().trim().min(1).max(80).optional(),
    data: reusablePresetSchema.optional(),
  })
  .strict()
  .refine((record) => record.name !== undefined || record.data !== undefined, {
    message: 'Provide a name or rules to update.',
  });
export const savedRecordSchema = z
  .object({
    id: z.uuid(),
    name: z.string().min(1).max(80),
    kind: z.literal('preset'),
    data: presetSchema,
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  })
  .strict();
export const savedRecordsSchema = z.array(savedRecordSchema).max(200);
export const recordIdSchema = z.uuid();
export const kindSchema = z.literal('preset');

/** Saved account data consists exclusively of reusable randomizer rules. */
export function validateCatalogReferences(
  kind: 'preset',
  data: RandomizerPreset,
  catalog: Item[] = CATALOG,
): void {
  if (kind !== 'preset') throw new Error('Only randomizer presets can be saved.');
  const items = new Map(catalog.map((item) => [item.id, item]));
  const requireItem = (itemId: string) => {
    const item = items.get(itemId);
    if (!item) throw new Error(`Unknown item: ${itemId}`);
    if (!isRandomItemEligible(item)) throw new Error('This item is excluded from randomizers.');
    return item;
  };
  if (new Set(data.slots.map((slot) => slot.id)).size !== data.slots.length)
    throw new Error('Slot identifiers must be unique.');
  for (const slot of data.slots) {
    for (const itemId of [...slot.pool, ...(slot.fixedItemId ? [slot.fixedItemId] : [])]) {
      if (requireItem(itemId).category !== slot.category)
        throw new Error('An eligible item has the wrong category.');
    }
    const selectedIds = slot.fixedItemId ? [slot.fixedItemId] : slot.pool;
    if (slot.category === 'weapon' && selectedIds.length) {
      const maximum = slot.levelMax ?? slot.levelMin ?? 1;
      if (
        !selectedIds.some((itemId) => (requireItem(itemId).maxLevel ?? 4) >= maximum) &&
        (slot.fixedItemId || !slot.optional)
      )
        throw new Error('No eligible weapon supports the selected upgrade range.');
    }
    if (slot.category !== 'weapon' && slot.attachments?.length)
      throw new Error('Only weapon slots can mount attachments.');
    for (const attachmentId of slot.attachments ?? [])
      if (requireItem(attachmentId).category !== 'attachment')
        throw new Error('Invalid attachment.');
    if (!slot.optional && !slot.fixedItemId && slot.pool.length === 0)
      throw new Error('A required slot has an empty eligible pool.');
  }
}
