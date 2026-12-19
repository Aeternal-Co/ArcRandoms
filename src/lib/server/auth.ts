import type { NextAuthOptions } from 'next-auth';
import { getServerSession } from 'next-auth';
import GitHubProvider from 'next-auth/providers/github';
import { getPool } from './db';
import { authMode, neonAuthBaseUrl } from './auth-config';
import { userForNeonSession } from './auth-identities';
import { HttpError } from './http';

export function authConfigured(): boolean {
  return authMode() !== 'none';
}

export const authOptions: NextAuthOptions = {
  secret: process.env.NEXTAUTH_SECRET,
  providers:
    authMode() === 'github'
      ? [
          GitHubProvider({
            clientId: process.env.GITHUB_ID!,
            clientSecret: process.env.GITHUB_SECRET!,
            checks: ['state', 'pkce'],
            authorization: { params: { scope: 'read:user user:email' } },
          }),
        ]
      : [],
  session: { strategy: 'jwt', maxAge: 7 * 24 * 60 * 60 },
  jwt: { maxAge: 7 * 24 * 60 * 60 },
  useSecureCookies: process.env.NODE_ENV === 'production',
  pages: { signIn: '/signin', error: '/signin' },
  callbacks: {
    async signIn({ account }) {
      return authMode() === 'github' && account?.provider === 'github';
    },
    async jwt({ token, account, user }) {
      if (account?.provider === 'github' && user) {
        const result = await getPool().query<{ id: string }>(
          `INSERT INTO users (provider, provider_account_id, name, email)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (provider, auth_issuer, provider_account_id) DO UPDATE
           SET name = EXCLUDED.name, email = EXCLUDED.email, updated_at = now()
           RETURNING id`,
          [
            'github',
            account.providerAccountId,
            user.name?.slice(0, 200) ?? null,
            user.email?.slice(0, 320) ?? null,
          ],
        );
        token.userId = result.rows[0].id;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user && typeof token.userId === 'string') session.user.id = token.userId;
      return session;
    },
    async redirect({ url, baseUrl }) {
      if (url.startsWith('/') && !url.startsWith('//')) return `${baseUrl}${url}`;
      try {
        if (new URL(url).origin === new URL(baseUrl).origin) return url;
      } catch {
        /* use safe home */
      }
      return baseUrl;
    },
  },
  logger: {
    error(code) {
      console.error('Authentication failed:', code);
    },
    warn(code) {
      console.warn('Authentication configuration warning:', code);
    },
    debug() {},
  },
};

export async function currentUser() {
  if (!authConfigured()) return null;
  if (authMode() === 'neon') {
    const { getNeonAuth } = await import('./neon-auth');
    // Always check upstream for saved-data access so revoked sessions cannot use a cookie cache.
    const result = await getNeonAuth()!.getSession({ query: { disableCookieCache: 'true' } });
    if (result.error) {
      if (result.error.status === 401) return null;
      throw new HttpError(503, 'Sign-in is temporarily unavailable. Please try again.');
    }
    if (!result.data?.user || !result.data?.session) return null;
    return userForNeonSession(getPool(), neonAuthBaseUrl()!, result.data);
  }
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return null;
  // Removing a user immediately invalidates access even while their JWT exists.
  const result = await getPool().query<{ id: string; name: string | null; email: string | null }>(
    'SELECT id, name, email FROM users WHERE id = $1',
    [session.user.id],
  );
  return result.rows[0] ?? null;
}
