import { currentUser } from '@/lib/server/auth';
import { publicAuthConfig } from '@/lib/server/auth-config';
import { failure, json } from '@/lib/server/http';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET() {
  try {
    return json({ ...publicAuthConfig(), user: await currentUser() });
  } catch (error) {
    return failure(error);
  }
}
