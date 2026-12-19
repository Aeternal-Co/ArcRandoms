import NextAuth from 'next-auth';
import { authConfigured, authOptions } from '@/lib/server/auth';
import { json } from '@/lib/server/http';

export const runtime = 'nodejs';
const handler = NextAuth(authOptions);
async function configuredHandler(...args: Parameters<typeof handler>) {
  if (!authConfigured())
    return json(
      { error: 'Sign-in is not configured. You can still build and randomize as a guest.' },
      503,
    );
  return handler(...args);
}
export { configuredHandler as GET, configuredHandler as POST };
