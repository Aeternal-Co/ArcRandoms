import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { neonAuthHandler } from '../src/lib/server/auth-proxy';

const mocks = vi.hoisted(() => ({ handler: vi.fn() }));
vi.mock('../src/lib/server/neon-auth', () => ({
  getNeonAuth: () => ({ handler: () => ({ GET: mocks.handler, POST: mocks.handler }) }),
}));
beforeEach(() => {
  vi.stubEnv('DATABASE_URL', 'postgresql://localhost/test');
  vi.stubEnv('NEXTAUTH_URL', 'https://arc.example');
  vi.stubEnv('NEON_AUTH_BASE_URL', 'https://auth.example/neondb/auth');
  vi.stubEnv('NEON_AUTH_COOKIE_SECRET', 'x'.repeat(32));
  vi.stubEnv('NEON_AUTH_GOOGLE_ENABLED', 'true');
  mocks.handler
    .mockReset()
    .mockImplementation(async () =>
      Response.json(
        { success: true },
        { headers: { 'Set-Cookie': 'session=example; HttpOnly; Secure; SameSite=Lax' } },
      ),
    );
});
afterEach(() => vi.unstubAllEnvs());
function request(path: string, body: unknown, origin = 'https://arc.example') {
  return neonAuthHandler(
    new Request(`https://arc.example/api/auth/${path}`, {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
    path.split('/'),
  );
}
describe('authentication request boundary', () => {
  it('dispatches validated signup and preserves SDK cookies with no-store responses', async () => {
    const response = await request('sign-up/email', {
      name: ' Raider ',
      email: 'raider@example.test',
      password: 'a long test password',
    });
    expect(response.status).toBe(200);
    expect(response.headers.get('set-cookie')).toContain('HttpOnly');
    expect(response.headers.get('cache-control')).toContain('no-store');
    expect(await mocks.handler.mock.calls[0][0].json()).toMatchObject({ name: 'Raider' });
    expect(await mocks.handler.mock.calls[0][1].params).toEqual({ path: ['sign-up', 'email'] });
  });
  it('rejects cross-origin login and missing origin before reaching the provider', async () => {
    const body = { email: 'raider@example.test', password: 'not a real password' };
    expect((await request('sign-in/email', body, 'https://evil.example')).status).toBe(403);
    expect((await request('sign-in/email', body, '')).status).toBe(403);
    expect(mocks.handler).not.toHaveBeenCalled();
  });
  it.each([
    ['sign-up/email', { name: 'Raider', email: 'raider@example.test', password: 'short' }],
    [
      'sign-up/email',
      {
        name: 'Raider',
        email: 'raider@example.test',
        password: 'long test password',
        userId: 'another-owner',
      },
    ],
    ['sign-in/social', { provider: 'google', callbackURL: 'https://evil.example' }],
    [
      'request-password-reset',
      { email: 'raider@example.test', redirectTo: '//evil.example/reset' },
    ],
    ['reset-password', { token: '', newPassword: 'a long test password' }],
  ])('rejects invalid or injected %s requests', async (path, body) => {
    expect((await request(path, body)).status).toBe(400);
    expect(mocks.handler).not.toHaveBeenCalled();
  });
  it('exposes only the auth methods used by the application', async () => {
    expect((await request('admin/create-user', {})).status).toBe(404);
    expect((await request('constructor', {})).status).toBe(404);
    vi.stubEnv('NEON_AUTH_GOOGLE_ENABLED', 'false');
    expect(
      (
        await request('sign-in/social', {
          provider: 'google',
          callbackURL: 'https://arc.example/auth/callback',
        })
      ).status,
    ).toBe(400);
    expect(mocks.handler).not.toHaveBeenCalled();
  });
  it('redacts upstream messages while preserving a useful error code and retry timing', async () => {
    mocks.handler.mockResolvedValue(
      Response.json(
        { code: 'INVALID_EMAIL_OR_PASSWORD', message: 'secret upstream diagnostic' },
        { status: 401, headers: { 'Retry-After': '5' } },
      ),
    );
    const response = await request('sign-in/email', {
      email: 'raider@example.test',
      password: 'not a real password',
    });
    expect(response.status).toBe(401);
    expect(response.headers.get('retry-after')).toBe('5');
    const body = await response.text();
    expect(body).toContain('INVALID_EMAIL_OR_PASSWORD');
    expect(body).not.toContain('secret upstream diagnostic');
  });
});
