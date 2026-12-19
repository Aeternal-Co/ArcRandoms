import { describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { readFile, readdir } from 'node:fs/promises';
import { applyMigrations } from '../scripts/migration-runner';
import type { Database } from '../src/lib/server/db';

function clientFor(db: PGlite): Database {
  return {
    async query(sql: string, values?: unknown[]) {
      if (values) return db.query(sql, values);
      const results = await db.exec(sql);
      return results.at(-1) ?? { rows: [] };
    },
  } as Database;
}

describe('PostgreSQL migration runner', () => {
  it('applies the actual repository migrations and skips them on a second run', async () => {
    const db = new PGlite();
    try {
      const files = (await readdir('db/migrations'))
        .filter((name) => /^\d+.*\.sql$/.test(name))
        .sort();
      const migrations = await Promise.all(
        files.map(async (name) => ({ name, sql: await readFile(`db/migrations/${name}`, 'utf8') })),
      );
      expect((await applyMigrations(clientFor(db), migrations)).applied).toEqual(files);
      expect((await applyMigrations(clientFor(db), migrations)).skipped).toEqual(files);
      expect((await db.query('SELECT version FROM schema_migrations')).rows).toHaveLength(
        files.length,
      );
      expect(
        (
          await db.query(
            "SELECT column_name FROM information_schema.columns WHERE table_name='kit_pools' AND column_name='metadata'",
          )
        ).rows,
      ).toHaveLength(1);
    } finally {
      await db.close();
    }
  }, 30_000);
  it('refuses changed or renamed applied migrations without modifying stored data', async () => {
    const db = new PGlite();
    try {
      const client = clientFor(db);
      const original = {
        name: '001_initial.sql',
        sql: 'CREATE TABLE checksum_probe (id integer PRIMARY KEY); INSERT INTO checksum_probe VALUES (1);',
      };
      await applyMigrations(client, [original]);
      await expect(
        applyMigrations(client, [
          { ...original, sql: original.sql + ' INSERT INTO checksum_probe VALUES (2);' },
        ]),
      ).rejects.toMatchObject({ code: 'MIGRATION_CHECKSUM_CHANGED' });
      await expect(
        applyMigrations(client, [{ ...original, name: '001_renamed.sql' }]),
      ).rejects.toMatchObject({ code: 'MIGRATION_IDENTITY_CHANGED' });
      expect((await db.query('SELECT id FROM checksum_probe')).rows).toEqual([{ id: 1 }]);
    } finally {
      await db.close();
    }
  }, 30_000);
  it('rolls back a failed migration together with its schema changes and history record', async () => {
    const db = new PGlite();
    try {
      await expect(
        applyMigrations(clientFor(db), [
          {
            name: '001_broken.sql',
            sql: 'CREATE TABLE rollback_probe (id integer); INSERT INTO absent_table VALUES (1);',
          },
        ]),
      ).rejects.toMatchObject({ code: 'MIGRATION_APPLY_FAILED' });
      expect(
        (
          await db.query(
            "SELECT table_name FROM information_schema.tables WHERE table_name='rollback_probe'",
          )
        ).rows,
      ).toEqual([]);
      expect((await db.query('SELECT version FROM schema_migrations')).rows).toEqual([]);
      // A retry can acquire the lock and succeed after the failed transaction.
      await expect(
        applyMigrations(clientFor(db), [
          { name: '001_fixed.sql', sql: 'CREATE TABLE rollback_probe (id integer);' },
        ]),
      ).resolves.toMatchObject({ applied: ['001_fixed.sql'] });
    } finally {
      await db.close();
    }
  }, 30_000);
  it('rejects duplicate numeric identities before issuing SQL', async () => {
    let queries = 0;
    const client = {
      async query() {
        queries++;
        return { rows: [] };
      },
    } as Database;
    await expect(
      applyMigrations(client, [
        { name: '001_a.sql', sql: 'SELECT 1' },
        { name: '1_b.sql', sql: 'SELECT 1' },
      ]),
    ).rejects.toMatchObject({ code: 'MIGRATION_IDENTITY_DUPLICATE' });
    expect(queries).toBe(0);
  });
});
