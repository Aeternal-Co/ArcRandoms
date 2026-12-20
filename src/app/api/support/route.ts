import { json } from '@/lib/server/http';
import { supportConfig } from '@/lib/server/support';
export const runtime = 'nodejs';
export function GET() {
  return json(supportConfig());
}
