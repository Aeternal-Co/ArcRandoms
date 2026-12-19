import { afterEach, describe, expect, it, vi } from 'vitest';

const constructed = vi.hoisted(() => ({ options: {} as Record<string, unknown> }));
vi.mock('pg', () => ({
  Pool: class {
    constructor(options: Record<string, unknown>) {
      constructed.options = options;
    }
    on() {}
  },
}));

afterEach(() => {
  vi.unstubAllEnvs();
  delete (globalThis as unknown as { arcPool?: unknown }).arcPool;
});

describe('production database transport', () => {
  it('cannot be downgraded by connection-string SSL flags or a local SSL switch', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv(
      'DATABASE_URL',
      'postgresql://test:password@db.example/arc?ssl=false&sslmode=disable&application_name=ArcRandoms',
    );
    vi.stubEnv('DATABASE_SSL', 'false');
    vi.stubEnv('DATABASE_CA_CERT', '');
    const { getPool } = await import('../src/lib/server/db');
    getPool();
    expect(constructed.options.ssl).toEqual({ rejectUnauthorized: true });
    const url = new URL(constructed.options.connectionString as string);
    expect(url.searchParams.has('ssl')).toBe(false);
    expect(url.searchParams.has('sslmode')).toBe(false);
    expect(url.searchParams.get('application_name')).toBe('ArcRandoms');
  });
});
