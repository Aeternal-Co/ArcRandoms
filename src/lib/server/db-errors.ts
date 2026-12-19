/** Operator-facing diagnostics deliberately never interpolate driver messages or URLs. */
export type ConfigurationErrorCode =
  'DATABASE_URL_MISSING' | 'DATABASE_URL_INVALID' | 'ENV_FILE_LOAD_FAILED';
const configurationMessages: Record<ConfigurationErrorCode, string> = {
  DATABASE_URL_MISSING:
    'DATABASE_URL is missing. Set it in the project-root .env.local file or the command environment, then run the command again.',
  DATABASE_URL_INVALID:
    'DATABASE_URL must be a valid postgres:// or postgresql:// connection URL with a database host and name. Copy the connection URL from your PostgreSQL provider.',
  ENV_FILE_LOAD_FAILED:
    'Environment configuration could not be loaded. Check the project-root .env files, quoting, and file permissions.',
};
export class ConfigurationError extends Error {
  constructor(public readonly code: ConfigurationErrorCode) {
    super(configurationMessages[code]);
    this.name = 'ConfigurationError';
  }
}
export type MigrationErrorCode =
  | 'MIGRATION_CHECKSUM_CHANGED'
  | 'MIGRATION_IDENTITY_INVALID'
  | 'MIGRATION_IDENTITY_DUPLICATE'
  | 'MIGRATION_IDENTITY_CHANGED'
  | 'MIGRATION_HISTORY_MISSING'
  | 'MIGRATION_FILES_UNAVAILABLE'
  | 'MIGRATION_APPLY_FAILED';
export function safeMigrationName(name: string): boolean {
  return /^\d+[A-Za-z0-9_.-]*\.sql$/.test(name) && name.length <= 200;
}
export class MigrationError extends Error {
  readonly migration?: string;
  constructor(
    public readonly code: MigrationErrorCode,
    migration?: string,
    options?: ErrorOptions,
  ) {
    super('Database migration could not complete.', options);
    this.name = 'MigrationError';
    if (migration && safeMigrationName(migration)) this.migration = migration;
  }
}
const tlsCodes = new Set([
  'ERR_TLS_CERT_ALTNAME_INVALID',
  'CERT_HAS_EXPIRED',
  'DEPTH_ZERO_SELF_SIGNED_CERT',
  'SELF_SIGNED_CERT_IN_CHAIN',
  'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
  'UNABLE_TO_GET_ISSUER_CERT_LOCALLY',
  'CERT_SIGNATURE_FAILURE',
]);
const networkCodes = new Set([
  'ETIMEDOUT',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'ECONNRESET',
  'EPIPE',
  '08000',
  '08001',
  '08003',
  '08004',
  '08006',
  '08007',
  '08P01',
]);
function codesFrom(error: unknown): string[] {
  const codes: string[] = [];
  const pending = [error];
  const seen = new Set<unknown>();
  while (pending.length && seen.size < 16) {
    const value = pending.shift();
    if (!value || typeof value !== 'object' || seen.has(value)) continue;
    seen.add(value);
    const entry = value as { code?: unknown; cause?: unknown; errors?: unknown };
    if (typeof entry.code === 'string') codes.push(entry.code);
    if (entry.cause) pending.push(entry.cause);
    if (Array.isArray(entry.errors)) pending.push(...entry.errors.slice(0, 8));
  }
  return codes;
}
function driverHint(error: unknown): string | undefined {
  const codes = codesFrom(error);
  if (codes.some((code) => tlsCodes.has(code)))
    return 'PostgreSQL TLS certificate verification failed. Check the provider certificate and DATABASE_CA_CERT; keep certificate verification enabled.';
  if (codes.includes('28P01') || codes.includes('28000'))
    return 'PostgreSQL rejected authentication or its connection policy. Check the provider connection URL, database role, and access settings.';
  if (codes.includes('3D000'))
    return 'The configured PostgreSQL database does not exist. Create it or use an existing database from your provider.';
  if (codes.includes('42501'))
    return 'The PostgreSQL role lacks permission to run this operation. Use a role with the required schema and table privileges.';
  if (codes.includes('ENOTFOUND') || codes.includes('EAI_AGAIN'))
    return 'The PostgreSQL hostname could not be resolved. Check the provider hostname and network/DNS access.';
  if (codes.includes('ECONNREFUSED'))
    return 'PostgreSQL refused the connection. Check the provider connection URL, port, database availability, and allowed network access.';
  if (codes.some((code) => networkCodes.has(code)))
    return 'The PostgreSQL connection failed or timed out. Check database availability, network access, and provider connection limits.';
  if (codes.includes('53300'))
    return 'PostgreSQL has reached its connection limit. Wait for connections to close or use the provider pooled connection URL.';
  if (codes.includes('57P03'))
    return 'PostgreSQL is not accepting connections yet. Wait for the provider database to become ready.';
  if (codes.includes('42P07') || codes.includes('42701') || codes.includes('42P06'))
    return 'A schema object already exists without matching migration history. Review the database and migration history; do not delete account data or edit applied migrations.';
  if (codes.includes('42P01') || codes.includes('42703'))
    return 'The database schema is missing a required table or column. Run db:migrate against the intended database before seeding or syncing.';
  if (codes.includes('42601'))
    return 'PostgreSQL rejected migration SQL syntax. Check the migration and supported PostgreSQL version.';
  if (codes.includes('23503') || codes.includes('23505') || codes.includes('23514'))
    return 'A database constraint rejected the operation. Check the reviewed catalog, migration history, and existing records.';
  return undefined;
}
export function formatDatabaseError(
  error: unknown,
  operation: 'Migration' | 'Seed' | 'Catalog sync' = 'Migration',
): string {
  const prefix = `${operation} failed.`;
  if (error instanceof ConfigurationError) return `${prefix} ${configurationMessages[error.code]}`;
  if (error instanceof MigrationError) {
    const file = error.migration ? ` (${error.migration})` : '';
    switch (error.code) {
      case 'MIGRATION_CHECKSUM_CHANGED':
        return `${prefix} An applied migration changed${file}. Restore its original contents and create a new migration for further changes.`;
      case 'MIGRATION_IDENTITY_INVALID':
        return `${prefix} A migration filename is invalid${file}. Use a numeric prefix and a simple .sql filename.`;
      case 'MIGRATION_IDENTITY_DUPLICATE':
        return `${prefix} Migration numbers or filenames are duplicated${file}. Give each migration a unique number without changing applied migration identities.`;
      case 'MIGRATION_IDENTITY_CHANGED':
        return `${prefix} An applied migration was renamed${file}. Restore the original filename before continuing.`;
      case 'MIGRATION_HISTORY_MISSING':
        return `${prefix} An applied migration is missing from this checkout. Restore the original migration files before continuing.`;
      case 'MIGRATION_FILES_UNAVAILABLE':
        return `${prefix} Migration files are missing or unreadable. Run the command from the checked-out application with its db/migrations directory intact.`;
      case 'MIGRATION_APPLY_FAILED':
        return `${prefix} A migration could not be applied${file}. ${driverHint(error) ?? 'Its transaction was rolled back where the connection allowed. Check the migration and database permissions.'}`;
    }
  }
  return `${prefix} ${driverHint(error) ?? 'The database operation could not complete. Check configuration, database availability, and migration history. Connection details were omitted.'}`;
}
