import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const poolState = vi.hoisted(() => ({ constructed: 0, connect: vi.fn(), end: vi.fn() }));
vi.mock('pg', () => ({
  Pool: class {
    constructor() {
      poolState.constructed++;
    }
    on() {}
    connect() {
      return poolState.connect();
    }
    end() {
      return poolState.end();
    }
  },
}));
vi.mock('../scripts/env', () => ({ assertScriptEnvironment() {} }));
import { closePool, getPool } from '../src/lib/server/db';
import { runMigrationCommand } from '../scripts/migrate';

let previousExitCode: typeof process.exitCode;
beforeEach(() => {
  previousExitCode = process.exitCode;
  poolState.constructed = 0;
  poolState.connect.mockReset();
  poolState.end.mockReset();
  poolState.end.mockResolvedValue(undefined);
  delete (globalThis as unknown as { arcPool?: unknown }).arcPool;
});
afterEach(async () => {
  await closePool();
  process.exitCode = previousExitCode;
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('database configuration and script lifecycle', () => {
  it.each(['', 'https://private-user:private-password@private-host/private-db', 'postgresql://'])(
    'rejects missing or invalid PostgreSQL URL configuration safely',
    (value) => {
      vi.stubEnv('DATABASE_URL', value);
      try {
        getPool();
        throw new Error('Expected invalid configuration');
      } catch (error) {
        expect(error).toMatchObject({ name: 'ConfigurationError' });
        expect((error as Error).message).not.toContain('private-password');
        expect((error as Error).message).not.toContain('private-host');
      }
      expect(poolState.constructed).toBe(0);
    },
  );
  it('closes only an existing pool without recreating one or reparsing changed configuration', async () => {
    vi.stubEnv('DATABASE_URL', 'postgresql://user:password@db.example/arc');
    getPool();
    vi.stubEnv('DATABASE_URL', 'invalid');
    await closePool();
    await closePool();
    expect(poolState.constructed).toBe(1);
    expect(poolState.end).toHaveBeenCalledTimes(1);
  });
  it('closes the pool when the migration connection fails and reports only a safe diagnostic', async () => {
    vi.stubEnv('DATABASE_URL', 'postgresql://user:password@db.example/arc');
    const secret = 'postgresql://private-user:private-password@private-host/private-db';
    poolState.connect.mockRejectedValue(Object.assign(new Error(secret), { code: 'ECONNREFUSED' }));
    const output = vi.spyOn(console, 'error').mockImplementation(() => {});
    await runMigrationCommand();
    expect(process.exitCode).toBe(1);
    expect(poolState.end).toHaveBeenCalledTimes(1);
    const rendered = output.mock.calls.flat().join(' ');
    expect(rendered).toContain('refused');
    expect(rendered).not.toContain(secret);
    expect(rendered).not.toContain('private-password');
  });
});
