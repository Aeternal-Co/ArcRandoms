import { afterEach, describe, expect, it, vi } from 'vitest';
import { GET as accountGet } from '../src/app/api/account/route';
import { GET as savedGet, POST as savedPost } from '../src/app/api/saved/route';
import { PATCH as savedPatch, DELETE as savedDelete } from '../src/app/api/saved/[id]/route';
import { authConfigured } from '../src/lib/server/auth';

afterEach(() => vi.unstubAllEnvs());
describe('account routes before authentication', () => {
  it('requires a strong secret and canonical HTTPS origin in production', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('DATABASE_URL', 'postgresql://localhost/test');
    vi.stubEnv('GITHUB_ID', 'configured');
    vi.stubEnv('GITHUB_SECRET', 'configured');
    vi.stubEnv('NEXTAUTH_SECRET', 'x'.repeat(32));
    vi.stubEnv('NEXTAUTH_URL', 'http://arc.example');
    expect(authConfigured()).toBe(false);
    vi.stubEnv('NEXTAUTH_URL', 'https://arc.example');
    expect(authConfigured()).toBe(true);
    vi.stubEnv('NEXTAUTH_SECRET', 'short');
    expect(authConfigured()).toBe(false);
  });
  it('advertises guest mode and does not need a database connection', async () => {
    vi.stubEnv('DATABASE_URL', '');
    const response = await accountGet();
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toContain('no-store');
    expect(await response.json()).toEqual({
      configured: false,
      authMode: 'none',
      methods: { emailPassword: false, google: false, github: false },
      user: null,
    });
  });
  it('refuses all saved-data reads and writes for guests', async () => {
    vi.stubEnv('DATABASE_URL', '');
    vi.stubEnv('NEXTAUTH_URL', 'https://arc.example');
    const url = 'https://arc.example/api/saved';
    const headers = { origin: 'https://arc.example', 'content-type': 'application/json' };
    const context = { params: Promise.resolve({ id: '00000000-0000-4000-8000-000000000001' }) };
    const responses = [
      await savedGet(new Request(url)),
      await savedPost(new Request(url, { method: 'POST', headers, body: '{}' })),
      await savedPatch(new Request(`${url}/id`, { method: 'PATCH', headers, body: '{}' }), context),
      await savedDelete(
        new Request(`${url}/id?kind=loadout`, { method: 'DELETE', headers }),
        context,
      ),
    ];
    for (const response of responses) {
      expect(response.status).toBe(401);
      expect(response.headers.get('cache-control')).toContain('no-store');
    }
  });
});
