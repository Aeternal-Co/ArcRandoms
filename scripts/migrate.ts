import { assertScriptEnvironment } from './env';
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import type { PoolClient } from 'pg';
import { getPool, closePool } from '../src/lib/server/db';
import { formatDatabaseError, MigrationError } from '../src/lib/server/db-errors';
import { applyMigrations, type MigrationInput } from './migration-runner';

async function readMigrations(): Promise<MigrationInput[]> {
  const directory = fileURLToPath(new URL('../db/migrations/', import.meta.url));
  try {
    const entries = await readdir(directory, { withFileTypes: true });
    const files = entries.filter((entry) => entry.isFile() && /^\d+.*\.sql$/.test(entry.name));
    return await Promise.all(
      files.map(async (file) => ({
        name: file.name,
        sql: await readFile(resolve(directory, file.name), 'utf8'),
      })),
    );
  } catch {
    throw new MigrationError('MIGRATION_FILES_UNAVAILABLE');
  }
}

/** Exported for a connection-failure lifecycle regression test. */
export async function runMigrationCommand(): Promise<void> {
  let client: PoolClient | undefined;
  try {
    assertScriptEnvironment();
    const migrations = await readMigrations();
    client = await getPool().connect();
    await applyMigrations(client, migrations, console.log);
    console.log('Database migrations are up to date.');
  } catch (error) {
    console.error(formatDatabaseError(error, 'Migration'));
    process.exitCode = 1;
  } finally {
    client?.release();
    try {
      await closePool();
    } catch (error) {
      console.error(formatDatabaseError(error, 'Migration'));
      process.exitCode = 1;
    }
  }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  void runMigrationCommand();
