import { createTipCheckout, supportFailure } from '@/lib/server/support';
export const runtime = 'nodejs';
export async function POST(request: Request) {
  try {
    return await createTipCheckout(request);
  } catch (error) {
    return supportFailure(error, 'Checkout is unavailable. Please try again.');
  }
}
