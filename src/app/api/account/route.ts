import { authConfigured, currentUser } from '@/lib/server/auth';
import { failure, json } from '@/lib/server/http';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET() {
  try {
    return json({ configured: authConfigured(), user: await currentUser() });
  } catch (error) {
    return failure(error);
  }
}
