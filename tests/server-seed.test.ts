import { describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import { seedDatabase } from '../src/lib/server/seed';
import type { Database } from '../src/lib/server/db';
import { CATALOG, KIT_DEFINITIONS } from '../src/lib/catalog';
import { restoreKitDefinitions, type CachedPoolRow } from '../src/lib/server/catalog';

describe('migration and local seed', () => {
  it('seeds all catalog, variants, compatibility, and kit pools with valid foreign keys and is idempotent', async () => {
    const db = new PGlite();
    try {
      await db.exec(await readFile('db/migrations/001_initial.sql', 'utf8'));
      await db.exec(await readFile('db/migrations/002_randomizer_policy.sql', 'utf8'));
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
      const restored = restoreKitDefinitions(definitions.rows, pools.rows);
      expect(restored.needsReseed).toBe(false);
      for (const tier of ['green', 'blue', 'pink'] as const) {
        expect(restored.kits[tier].pools.filter((pool) => pool.isDefault)).toHaveLength(
          KIT_DEFINITIONS[tier].pools.filter((pool) => pool.isDefault).length,
        );
        expect(restored.kits[tier].attachmentPolicy).toEqual(
          KIT_DEFINITIONS[tier].attachmentPolicy,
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
        [{ id: 'old-green', data: { ...KIT_DEFINITIONS.green, revision: 3 } }],
        [],
      );
      expect(legacy.needsReseed).toBe(true);
      expect(legacy.kits.green).toEqual(KIT_DEFINITIONS.green);
    } finally {
      await db.close();
    }
  }, 30_000);
});
