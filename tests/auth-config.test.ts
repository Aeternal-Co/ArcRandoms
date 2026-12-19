import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  appOrigin,
  authMode,
  neonAuthBaseUrl,
  publicAuthConfig,
} from '../src/lib/server/auth-config';

beforeEach(() => {
  for (const name of [
    'DATABASE_URL',
    'NEXTAUTH_URL',
    'NEXTAUTH_SECRET',
    'GITHUB_ID',
    'GITHUB_SECRET',
    'NEON_AUTH_BASE_URL',
    'NEON_AUTH_COOKIE_SECRET',
    'NEON_AUTH_GOOGLE_ENABLED',
  ])
    vi.stubEnv(name, '');
});
afterEach(() => vi.unstubAllEnvs());
describe('authentication configuration', () => {
  function configureNeon() {
    vi.stubEnv('DATABASE_URL', 'postgresql://localhost/test');
    vi.stubEnv('NEXTAUTH_URL', 'https://arc.example');
    vi.stubEnv('NEON_AUTH_BASE_URL', 'https://example.neonauth.neon.tech/neondb/auth/');
    vi.stubEnv('NEON_AUTH_COOKIE_SECRET', 'x'.repeat(32));
  }
  it('keeps guests available without auth configuration', () => {
    expect(authMode()).toBe('none');
    expect(publicAuthConfig().methods).toEqual({
      emailPassword: false,
      google: false,
      github: false,
    });
  });
  it('uses Neon without needing GitHub keys and enables Google only explicitly', () => {
    configureNeon();
    expect(authMode()).toBe('neon');
    expect(neonAuthBaseUrl()).toBe('https://example.neonauth.neon.tech/neondb/auth');
    expect(publicAuthConfig().methods).toEqual({
      emailPassword: true,
      google: false,
      github: false,
    });
    vi.stubEnv('NEON_AUTH_GOOGLE_ENABLED', 'true');
    expect(publicAuthConfig().methods.google).toBe(true);
    expect(JSON.stringify(publicAuthConfig())).not.toContain('x'.repeat(32));
    expect(JSON.stringify(publicAuthConfig())).not.toContain('neonauth');
  });
  it('fails closed for partial Neon configuration instead of switching identities', () => {
    configureNeon();
    vi.stubEnv('GITHUB_ID', 'id');
    vi.stubEnv('GITHUB_SECRET', 'secret');
    vi.stubEnv('NEXTAUTH_SECRET', 's'.repeat(32));
    vi.stubEnv('NEON_AUTH_COOKIE_SECRET', 'short');
    expect(authMode()).toBe('none');
  });
  it.each([
    'http://auth.example/auth',
    'https://user:password@auth.example/auth',
    'https://auth.example/auth?secret=x',
    'https://auth.example/auth#fragment',
  ])('rejects an unsafe auth service URL: %s', (url) => {
    configureNeon();
    vi.stubEnv('NEON_AUTH_BASE_URL', url);
    expect(authMode()).toBe('none');
  });
  it('requires a canonical HTTPS app origin in production', () => {
    configureNeon();
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXTAUTH_URL', 'http://arc.example');
    expect(appOrigin()).toBeNull();
    expect(authMode()).toBe('none');
    vi.stubEnv('NEXTAUTH_URL', 'https://arc.example/path');
    expect(appOrigin()).toBeNull();
    vi.stubEnv('NEXTAUTH_URL', 'https://arc.example');
    expect(authMode()).toBe('neon');
  });
  it('preserves legacy GitHub when Neon is not selected', () => {
    vi.stubEnv('DATABASE_URL', 'postgresql://localhost/test');
    vi.stubEnv('NEXTAUTH_URL', 'https://arc.example');
    vi.stubEnv('NEXTAUTH_SECRET', 'x'.repeat(32));
    vi.stubEnv('GITHUB_ID', 'id');
    vi.stubEnv('GITHUB_SECRET', 'secret');
    expect(authMode()).toBe('github');
    expect(publicAuthConfig().methods.github).toBe(true);
  });
});
