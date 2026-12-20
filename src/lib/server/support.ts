import { z } from 'zod';
import { HttpError, json, readJson, verifyOrigin } from './http';
import { tipCents, type SupportConfig } from '../support';

export function supportConfig(): SupportConfig {
  return {
    stripeConfigured: /^sk_(test|live)_\S+$/.test(process.env.STRIPE_SECRET_KEY?.trim() ?? ''),
    turnstileSiteKey: process.env.TURNSTILE_SECRET_KEY?.trim()
      ? process.env.TURNSTILE_SITE_KEY?.trim() || null
      : null,
  };
}

export function supportFailure(error: unknown, fallback: string): Response {
  if (error instanceof HttpError) return json({ error: error.message }, error.status);
  if (error instanceof z.ZodError)
    return json({ error: 'Invalid request. Please try again.' }, 400);
  return json({ error: fallback }, 503);
}

export async function revealContact(request: Request): Promise<Response> {
  verifyOrigin(request);
  const { token } = z
    .object({ token: z.string().min(1).max(2048) })
    .strict()
    .parse(await readJson(request));
  if (!supportConfig().turnstileSiteKey)
    throw new HttpError(503, 'Email verification is temporarily unavailable.');
  const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      secret: process.env.TURNSTILE_SECRET_KEY!.trim(),
      response: token,
    }),
    signal: AbortSignal.timeout(8000),
    cache: 'no-store',
  });
  if (!response.ok) throw new HttpError(503, 'Verification is unavailable. Please try again.');
  const result = z
    .object({
      success: z.boolean(),
      hostname: z.string().optional(),
      action: z.string().optional(),
    })
    .safeParse(await response.json());
  const hostname = new URL(process.env.NEXTAUTH_URL ?? request.url).hostname;
  if (
    !result.success ||
    !result.data.success ||
    result.data.hostname !== hostname ||
    result.data.action !== 'contact_email'
  )
    throw new HttpError(403, 'Verification failed or expired. Please try again.');
  // This address is returned only after server verification; never pass it to homepage props.
  return json({ email: process.env.CONTACT_EMAIL?.trim() || 'Ryankane91@gmail.com' });
}

export async function createTipCheckout(request: Request): Promise<Response> {
  verifyOrigin(request);
  const body = z
    .object({ amount: z.string().max(20), requestId: z.uuid() })
    .strict()
    .parse(await readJson(request));
  let cents: number;
  try {
    cents = tipCents(body.amount);
  } catch (error) {
    throw new HttpError(400, error instanceof Error ? error.message : 'Invalid tip amount.');
  }
  if (!supportConfig().stripeConfigured)
    throw new HttpError(503, 'Tips are not available yet. Please check back soon.');
  const origin = new URL(process.env.NEXTAUTH_URL ?? request.url).origin;
  const params = new URLSearchParams({
    mode: 'payment',
    'line_items[0][price_data][currency]': 'usd',
    'line_items[0][price_data][product_data][name]': 'Support Arc Randoms',
    'line_items[0][price_data][unit_amount]': String(cents),
    'line_items[0][quantity]': '1',
    success_url: `${origin}/?tip=return#support`,
    cancel_url: `${origin}/?tip=cancel#support`,
  });
  const response = await fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST',
    headers: {
      authorization: `Bearer ${process.env.STRIPE_SECRET_KEY!.trim()}`,
      'content-type': 'application/x-www-form-urlencoded',
      'idempotency-key': `arc-tip-${body.requestId}`,
    },
    body: params,
    cache: 'no-store',
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new HttpError(503, 'Checkout is unavailable. Please try again.');
  const session = z.object({ url: z.url() }).safeParse(await response.json());
  if (!session.success) throw new HttpError(503, 'Unable to open checkout. Please try again.');
  const url = new URL(session.data.url);
  if (
    url.protocol !== 'https:' ||
    url.hostname !== 'checkout.stripe.com' ||
    url.port ||
    url.username ||
    url.password
  )
    throw new HttpError(503, 'Unable to open checkout. Please try again.');
  return json({ url: url.href });
}
