import { describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import {
  seedDatabase,
  seedKitDefinitions,
  seedAttachmentCompatibility,
} from '../src/lib/server/seed';
import type { Database } from '../src/lib/server/db';
import { CATALOG, KIT_DEFINITIONS } from '../src/lib/catalog';
import { restoreKitDefinitions, type CachedPoolRow } from '../src/lib/server/catalog';

describe('migration and local seed', () => {
  it('seeds all catalog, variants, compatibility, and kit pools with valid foreign keys and is idempotent', async () => {
    const db = new PGlite();
    try {
      await db.exec(await readFile('db/migrations/001_initial.sql', 'utf8'));
      await db.exec(await readFile('db/migrations/002_randomizer_policy.sql', 'utf8'));
      await db.exec(await readFile('db/migrations/004_random_supply_pools.sql', 'utf8'));
      await db.exec('BEGIN');
      await seedDatabase(db as unknown as Database);
      await db.exec('COMMIT');
      await db.exec('BEGIN');
      await seedDatabase(db as unknown as Database);
      await db.exec('COMMIT');
      expect((await db.query('SELECT id FROM items')).rows).toHaveLength(CATALOG.length);
      expect((await db.query('SELECT id FROM users')).rows).toHaveLength(0);
      expect((await db.query('SELECT id FROM variants')).rows.length).toBeGreaterThan(0);
      expect((await db.query('SELECT id FROM compatibility_rules')).rows.length).toBeGreaterThan(0);
      expect((await db.query('SELECT id FROM kit_definitions')).rows).toHaveLength(3);
      const expectedPools = Object.values(KIT_DEFINITIONS).reduce(
        (sum, kit) => sum + kit.pools.reduce((total, pool) => total + pool.itemIds.length, 0),
        0,
      );
      expect((await db.query('SELECT * FROM kit_pools')).rows).toHaveLength(expectedPools);
      const definitions = await db.query<{ id: string; data: unknown }>(
        'SELECT id,data FROM kit_definitions',
      );
      const pools = await db.query<CachedPoolRow>('SELECT * FROM kit_pools ORDER BY pool_index');
      const pinkId = definitions.rows.find(
        (row) => (row.data as { tier: string }).tier === 'pink',
      )!.id;
      expect(
        pools.rows.find((pool) => pool.kit_definition_id === pinkId && pool.category === 'utility')
          ?.metadata,
      ).toMatchObject({
        itemWeights: KIT_DEFINITIONS.pink.pools.find((pool) => pool.category === 'utility')!
          .itemWeights,
      });
      const restored = restoreKitDefinitions(definitions.rows, pools.rows);
      expect(restored.needsReseed).toBe(false);
      for (const tier of ['green', 'blue', 'pink'] as const) {
        const randomPools = restored.kits[tier].pools.filter((pool) => pool.category === 'random');
        expect(randomPools.map((pool) => ({ ...pool, itemIds: [...pool.itemIds].sort() }))).toEqual(
          KIT_DEFINITIONS[tier].pools
            .filter((pool) => pool.category === 'random')
            .map((pool) => ({ ...pool, itemIds: [...pool.itemIds].sort() })),
        );
        for (const pool of pools.rows.filter(
          (pool) =>
            pool.kit_definition_id ===
              definitions.rows.find((row) => (row.data as { tier: string }).tier === tier)!.id &&
            pool.category === 'random',
        ))
          expect(pool.metadata).toMatchObject({
            label: KIT_DEFINITIONS[tier].pools[pool.pool_index].label,
          });
        expect(restored.kits[tier].pools.filter((pool) => pool.isDefault)).toHaveLength(
          KIT_DEFINITIONS[tier].pools.filter((pool) => pool.isDefault).length,
        );
        expect(restored.kits[tier].attachmentPolicy).toEqual(
          KIT_DEFINITIONS[tier].attachmentPolicy,
        );
        expect(
          restored.kits[tier].pools.find((pool) => pool.category === 'utility')?.itemWeights,
        ).toEqual(
          KIT_DEFINITIONS[tier].pools.find((pool) => pool.category === 'utility')?.itemWeights,
        );
        for (const pool of KIT_DEFINITIONS[tier].pools.filter((pool) => pool.quantityRanges)) {
          expect(
            restored.kits[tier].pools.find((entry) => entry.category === pool.category)
              ?.quantityRanges,
          ).toEqual(pool.quantityRanges);
        }
      }
      expect(restored.kits.pink.pools.find((pool) => pool.quantityCaps)?.quantityCaps).toEqual({
        'vita-shot': 1,
      });
      const legacy = restoreKitDefinitions(
        Object.values(KIT_DEFINITIONS).map((kit) => ({
          id: `old-${kit.tier}`,
          data: { ...kit, revision: kit.revision! - 1, pools: [] },
        })),
        [],
      );
      expect(legacy.needsReseed).toBe(true);
      expect(legacy.kits).toEqual(KIT_DEFINITIONS);
      await db.query(
        "UPDATE items SET data=jsonb_set(data, '{value}', '123456'::jsonb) WHERE id='herbal-bandage'",
      );
      await db.query("UPDATE kit_definitions SET data=jsonb_set(data, '{revision}', '1'::jsonb)");
      await db.exec('BEGIN');
      await seedKitDefinitions(db as unknown as Database);
      await db.exec('COMMIT');
      expect(
        (
          await db.query<{ value: number }>(
            "SELECT (data->>'value')::integer AS value FROM items WHERE id='herbal-bandage'",
          )
        ).rows[0].value,
      ).toBe(123456);
      const refreshed = restoreKitDefinitions(
        (await db.query<{ id: string; data: unknown }>('SELECT id,data FROM kit_definitions')).rows,
        (await db.query<CachedPoolRow>('SELECT * FROM kit_pools ORDER BY pool_index')).rows,
      );
      expect(refreshed.needsReseed).toBe(false);
      await db.query(
        "UPDATE items SET data=jsonb_set(data,'{attachmentSlots}','[\"stock\",\"muzzle\"]'::jsonb) WHERE id='tempest'",
      );
      const pricesBefore = (
        await db.query(
          "SELECT id,data->'value' AS value,cached_at,source_updated_at FROM items ORDER BY id",
        )
      ).rows;
      const kitsBefore = (await db.query('SELECT * FROM kit_definitions ORDER BY id')).rows;
      await db.exec('BEGIN');
      const mounting = await seedAttachmentCompatibility(db as unknown as Database);
      await seedAttachmentCompatibility(db as unknown as Database);
      await db.exec('COMMIT');
      expect(mounting.weapons).toBe(26);
      expect(mounting.attachments).toBe(38);
      expect(
        (await db.query("SELECT data->'attachmentSlots' AS slots FROM items WHERE id='tempest'"))
          .rows[0],
      ).toEqual({ slots: ['muzzle', 'underbarrel', 'magazine'] });
      expect(
        (
          await db.query(
            "SELECT * FROM compatibility_rules WHERE compatible_item_id='tempest' AND data->>'slot'='stock'",
          )
        ).rows,
      ).toHaveLength(0);
      expect(
        (
          await db.query(
            "SELECT * FROM compatibility_rules WHERE compatible_item_id='venator' AND data->>'slot'='muzzle'",
          )
        ).rows,
      ).toHaveLength(0);
      expect(
        (
          await db.query(
            "SELECT id,data->'value' AS value,cached_at,source_updated_at FROM items ORDER BY id",
          )
        ).rows,
      ).toEqual(pricesBefore);
      expect((await db.query('SELECT * FROM kit_definitions ORDER BY id')).rows).toEqual(
        kitsBefore,
      );
      expect(
        refreshed.kits.pink.pools.find((pool) => pool.category === 'utility')?.itemWeights,
      ).toEqual(
        KIT_DEFINITIONS.pink.pools.find((pool) => pool.category === 'utility')!.itemWeights,
      );
    } finally {
      await db.close();
    }
  }, 30_000);
});
