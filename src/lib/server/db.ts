import { Pool, type PoolClient, type QueryResultRow } from 'pg';
import { ConfigurationError } from './db-errors';

export interface Database {
  query<T extends QueryResultRow = QueryResultRow>(
    sql: string,
    values?: unknown[],
  ): Promise<{ rows: T[]; rowCount?: number | null }>;
}

const globalDatabase = globalThis as unknown as { arcPool?: Pool };

export function databaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}

export function validateDatabaseConfiguration(): URL {
  const raw = process.env.DATABASE_URL?.trim();
  if (!raw) throw new ConfigurationError('DATABASE_URL_MISSING');
  let connection: URL;
  try {
    connection = new URL(raw);
  } catch {
    throw new ConfigurationError('DATABASE_URL_INVALID');
  }
  if (
    !['postgres:', 'postgresql:'].includes(connection.protocol) ||
    !connection.hostname ||
    connection.pathname.length < 2 ||
    connection.hash
  )
    throw new ConfigurationError('DATABASE_URL_INVALID');
  return connection;
}

export function getPool(): Pool {
  if (!globalDatabase.arcPool) {
    const connection = validateDatabaseConfiguration();
    const useTLS =
      process.env.NODE_ENV === 'production' ||
      process.env.DATABASE_SSL === 'true' ||
      (process.env.DATABASE_SSL !== 'false' &&
        connection.searchParams.get('sslmode') !== null &&
        connection.searchParams.get('sslmode') !== 'disable');
    // pg connection-string SSL flags override explicit options; strip them so a
    // hosted provider's common sslmode=require cannot disable certificate checks.
    for (const key of ['ssl', 'sslmode', 'sslcert', 'sslkey', 'sslrootcert', 'uselibpqcompat'])
      connection.searchParams.delete(key);
    globalDatabase.arcPool = new Pool({
      connectionString: connection.href,
      max: 3,
      idleTimeoutMillis: 20_000,
      connectionTimeoutMillis: 5_000,
      query_timeout: 10_000,
      ssl: useTLS
        ? {
            rejectUnauthorized: true,
            ...(process.env.DATABASE_CA_CERT ? { ca: process.env.DATABASE_CA_CERT } : {}),
          }
        : false,
    });
    // Do not log connection strings or credentials on connection errors.
    globalDatabase.arcPool.on('error', () => console.error('An idle database connection failed.'));
  }
  return globalDatabase.arcPool;
}

/** Cleanup must never create a new pool or re-parse a failing connection URL. */
export async function closePool(): Promise<void> {
  const pool = globalDatabase.arcPool;
  delete globalDatabase.arcPool;
  if (pool) await pool.end();
}

export async function transaction<T>(action: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const value = await action(client);
    await client.query('COMMIT');
    return value;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}
