import { createNeonAuth } from '@neon/auth/next/server';
import { authMode, neonAuthBaseUrl } from './auth-config';

let instance: ReturnType<typeof createNeonAuth> | undefined;
export function getNeonAuth() {
  if (authMode() !== 'neon') return null;
  instance ??= createNeonAuth({
    baseUrl: neonAuthBaseUrl()!,
    cookies: { secret: process.env.NEON_AUTH_COOKIE_SECRET!, sameSite: 'lax', sessionDataTtl: 300 },
    logLevel: 'silent',
  });
  return instance;
}
