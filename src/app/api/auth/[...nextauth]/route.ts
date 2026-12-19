import NextAuth from 'next-auth';
import { authConfigured, authOptions } from '@/lib/server/auth';
import { authMode } from '@/lib/server/auth-config';
import { neonAuthHandler } from '@/lib/server/auth-proxy';
import { json } from '@/lib/server/http';

export const runtime = 'nodejs';
const handler = NextAuth(authOptions);
async function configuredHandler(
  request: Request,
  context: { params: Promise<{ nextauth: string[] }> },
) {
  if (authMode() === 'neon') return neonAuthHandler(request, (await context.params).nextauth);
  if (!authConfigured())
    return json({ error: 'Sign-in is unavailable. You can still randomize as a guest.' }, 503);
  return handler(request, context);
}
export { configuredHandler as GET, configuredHandler as POST };
