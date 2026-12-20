import { revealContact, supportFailure } from '@/lib/server/support';
export const runtime = 'nodejs';
export async function POST(request: Request) {
  try {
    return await revealContact(request);
  } catch (error) {
    return supportFailure(error, 'Email verification is unavailable. Please try again.');
  }
}
