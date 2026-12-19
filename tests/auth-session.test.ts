import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { currentUser } from '../src/lib/server/auth';
const mocks = vi.hoisted(() => ({ getSession: vi.fn(), query: vi.fn() }));
vi.mock('../src/lib/server/neon-auth', () => ({
  getNeonAuth: () => ({ getSession: mocks.getSession }),
}));
vi.mock('../src/lib/server/db', () => ({ getPool: () => ({ query: mocks.query }) }));
beforeEach(() => {
  vi.stubEnv('DATABASE_URL', 'postgresql://localhost/test');
  vi.stubEnv('NEXTAUTH_URL', 'https://arc.example');
  vi.stubEnv('NEON_AUTH_BASE_URL', 'https://auth.example/auth');
  vi.stubEnv('NEON_AUTH_COOKIE_SECRET', 'x'.repeat(32));
  mocks.getSession.mockReset();
  mocks.query.mockReset();
});
afterEach(() => vi.unstubAllEnvs());
describe('server-side Neon session authorization', () => {
  it('uses the provider-verified subject and the app database identity for ownership', async () => {
    mocks.getSession.mockResolvedValue({
      data: {
        user: { id: 'neon-subject', name: 'Raider', email: 'raider@example.test' },
        session: {
          id: 'session',
          userId: 'neon-subject',
          expiresAt: new Date(Date.now() + 3600000).toISOString(),
        },
      },
      error: null,
    });
    mocks.query.mockResolvedValue({
      rows: [{ id: 'private-app-owner', name: 'Raider', email: 'raider@example.test' }],
    });
    expect((await currentUser())?.id).toBe('private-app-owner');
    expect(mocks.getSession).toHaveBeenCalledWith({ query: { disableCookieCache: 'true' } });
    expect(mocks.query.mock.calls[0][1]).toEqual([
      'https://auth.example/auth',
      'neon-subject',
      'Raider',
      'raider@example.test',
    ]);
  });
  it.each([
    { data: null, error: null },
    { data: null, error: { status: 401 } },
  ])('does not create an owner for a missing or revoked session', async (result) => {
    mocks.getSession.mockResolvedValue(result);
    expect(await currentUser()).toBeNull();
    expect(mocks.query).not.toHaveBeenCalled();
  });
  it('denies saved-data access when the identity service cannot validate the session', async () => {
    mocks.getSession.mockResolvedValue({
      data: null,
      error: { status: 503, message: 'private upstream details' },
    });
    await expect(currentUser()).rejects.toMatchObject({
      status: 503,
      message: 'Sign-in is temporarily unavailable. Please try again.',
    });
    expect(mocks.query).not.toHaveBeenCalled();
  });
});
