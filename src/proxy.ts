import { NextResponse, type NextRequest } from 'next/server';
import { getNeonAuth } from '@/lib/server/neon-auth';

/** Only the OAuth return needs middleware; guest pages and randomizers stay public. */
export async function proxy(request: NextRequest) {
  const auth = getNeonAuth();
  if (!auth) return NextResponse.next();
  try {
    return await auth.middleware({ loginUrl: '/signin', publicRoutes: ['/auth/callback'] })(
      request,
    );
  } catch {
    return NextResponse.redirect(new URL('/signin?error=oauth', request.url));
  }
}
export const config = { matcher: ['/auth/callback'] };
