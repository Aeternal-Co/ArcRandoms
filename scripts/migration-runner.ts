import { createHash } from 'node:crypto';
import type { Database } from '../src/lib/server/db';
import { MigrationError, safeMigrationName } from '../src/lib/server/db-errors';

export interface MigrationInput {
  name: string;
  sql: string;
}
export interface MigrationResult {
  applied: string[];
  skipped: string[];
}
const lockId = 714228190;

/** Apply immutable, ordered SQL migrations on one client under a session lock. */
export async function applyMigrations(
  client: Database,
  inputs: MigrationInput[],
  log: (message: string) => void = () => {},
): Promise<MigrationResult> {
  if (!inputs.length) throw new MigrationError('MIGRATION_FILES_UNAVAILABLE');
  const versions = new Set<string>();
  for (const migration of inputs) {
    if (!safeMigrationName(migration.name) || !migration.sql.trim())
      throw new MigrationError('MIGRATION_IDENTITY_INVALID', migration.name);
    const version = BigInt(migration.name.match(/^\d+/)![0]).toString();
    if (versions.has(version))
      throw new MigrationError('MIGRATION_IDENTITY_DUPLICATE', migration.name);
    versions.add(version);
  }
  const migrations = [...inputs].sort((a, b) => {
    const left = BigInt(a.name.match(/^\d+/)![0]);
    const right = BigInt(b.name.match(/^\d+/)![0]);
    return left < right ? -1 : left > right ? 1 : a.name.localeCompare(b.name);
  });
  const result: MigrationResult = { applied: [], skipped: [] };
  let locked = false;
  try {
    await client.query(`SELECT pg_advisory_lock(${lockId})`);
    locked = true;
    await client.query(
      'CREATE TABLE IF NOT EXISTS schema_migrations (version text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())',
    );
    const history = await client.query<{ version: string; checksum: string }>(
      'SELECT version, checksum FROM schema_migrations ORDER BY version',
    );
    for (const applied of history.rows) {
      if (migrations.some((migration) => migration.name === applied.version)) continue;
      const prefix = safeMigrationName(applied.version)
        ? BigInt(applied.version.match(/^\d+/)![0]).toString()
        : undefined;
      const renamed = migrations.find(
        (migration) => BigInt(migration.name.match(/^\d+/)![0]).toString() === prefix,
      );
      throw new MigrationError(
        renamed ? 'MIGRATION_IDENTITY_CHANGED' : 'MIGRATION_HISTORY_MISSING',
        renamed?.name,
      );
    }
    for (const migration of migrations) {
      const checksum = createHash('sha256').update(migration.sql).digest('hex');
      const existing = history.rows.find((row) => row.version === migration.name);
      if (existing) {
        if (existing.checksum !== checksum)
          throw new MigrationError('MIGRATION_CHECKSUM_CHANGED', migration.name);
        result.skipped.push(migration.name);
        continue;
      }
      let began = false;
      try {
        await client.query('BEGIN');
        began = true;
        await client.query(migration.sql);
        await client.query('INSERT INTO schema_migrations (version, checksum) VALUES ($1, $2)', [
          migration.name,
          checksum,
        ]);
        await client.query('COMMIT');
      } catch (error) {
        if (began) await client.query('ROLLBACK').catch(() => undefined);
        throw new MigrationError('MIGRATION_APPLY_FAILED', migration.name, { cause: error });
      }
      result.applied.push(migration.name);
      log(`Applied ${migration.name}`);
    }
    return result;
  } finally {
    if (locked) await client.query(`SELECT pg_advisory_unlock(${lockId})`).catch(() => undefined);
  }
}
