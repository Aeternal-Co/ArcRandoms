import { describe, expect, it } from 'vitest';
import {
  ConfigurationError,
  MigrationError,
  formatDatabaseError,
} from '../src/lib/server/db-errors';

const secret = 'postgresql://private-user:private-password@private-host/secret-db';
describe('redacted database diagnostics', () => {
  it.each([
    ['ENOTFOUND', 'hostname'],
    ['ECONNREFUSED', 'refused'],
    ['ETIMEDOUT', 'timed out'],
    ['28P01', 'authentication'],
    ['3D000', 'does not exist'],
    ['42501', 'permission'],
    ['SELF_SIGNED_CERT_IN_CHAIN', 'certificate'],
    ['53300', 'connection limit'],
    ['42P07', 'schema object'],
  ])('maps %s without driver details', (code, expected) => {
    const error = Object.assign(new Error(secret), { code, detail: secret, stack: secret });
    const message = formatDatabaseError(error);
    expect(message).toContain(expected);
    expect(message).not.toContain(secret);
    expect(message).not.toContain('private-password');
    expect(message).not.toContain('private-host');
  });
  it('uses safe configuration messages and never prints an unknown error', () => {
    expect(formatDatabaseError(new ConfigurationError('DATABASE_URL_MISSING'))).toContain(
      'DATABASE_URL is missing',
    );
    expect(formatDatabaseError(new ConfigurationError('DATABASE_URL_INVALID'))).toContain(
      'valid postgres://',
    );
    expect(formatDatabaseError(new Error(secret))).not.toContain(secret);
    expect(formatDatabaseError({ code: secret, message: secret })).not.toContain(secret);
  });
  it('recognizes nested connection errors without displaying nested messages', () => {
    const error = new AggregateError(
      [Object.assign(new Error(secret), { code: 'ECONNREFUSED' })],
      secret,
    );
    expect(formatDatabaseError(error)).toContain('refused');
    expect(formatDatabaseError(error)).not.toContain(secret);
  });
  it('identifies a migration and its driver category without displaying SQL or driver values', () => {
    const cause = Object.assign(new Error(secret), { code: '42501' });
    const message = formatDatabaseError(
      new MigrationError('MIGRATION_APPLY_FAILED', '002_policy.sql', { cause }),
    );
    expect(message).toContain('002_policy.sql');
    expect(message).toContain('permission');
    expect(message).not.toContain(secret);
    expect(
      formatDatabaseError(new MigrationError('MIGRATION_IDENTITY_INVALID', secret)),
    ).not.toContain(secret);
  });
});
