export type AuthMode = 'neon' | 'github' | 'none';

export function appOrigin(): string | null {
  try {
    const url = new URL(process.env.NEXTAUTH_URL ?? '');
    if (
      (url.protocol !== 'https:' &&
        !(url.protocol === 'http:' && process.env.NODE_ENV !== 'production')) ||
      url.username ||
      url.password ||
      url.pathname !== '/' ||
      url.search ||
      url.hash
    )
      return null;
    return url.origin;
  } catch {
    return null;
  }
}

export function neonAuthBaseUrl(): string | null {
  try {
    const url = new URL(process.env.NEON_AUTH_BASE_URL ?? '');
    if (
      url.protocol !== 'https:' ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      url.href.length > 2048
    )
      return null;
    return url.href.replace(/\/$/, '');
  } catch {
    return null;
  }
}

export function authMode(): AuthMode {
  if (!process.env.DATABASE_URL?.trim() || !appOrigin()) return 'none';
  if (process.env.NEON_AUTH_BASE_URL || process.env.NEON_AUTH_COOKIE_SECRET) {
    return neonAuthBaseUrl() && (process.env.NEON_AUTH_COOKIE_SECRET?.length ?? 0) >= 32
      ? 'neon'
      : 'none';
  }
  return (process.env.NEXTAUTH_SECRET?.length ?? 0) >= 32 &&
    process.env.GITHUB_ID &&
    process.env.GITHUB_SECRET
    ? 'github'
    : 'none';
}

export function publicAuthConfig() {
  const mode = authMode();
  return {
    configured: mode !== 'none',
    authMode: mode,
    methods: {
      emailPassword: mode === 'neon',
      google: mode === 'neon' && process.env.NEON_AUTH_GOOGLE_ENABLED === 'true',
      github: mode === 'github',
    },
  };
}
