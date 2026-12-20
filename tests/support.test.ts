import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST as contact } from '../src/app/api/contact/route';
import { POST as checkout } from '../src/app/api/tips/checkout/route';
import { GET as config } from '../src/app/api/support/route';
import { tipCents } from '../src/lib/support';
import { shouldSkipSpins } from '../src/lib/spin-motion';

const id = '00000000-0000-4000-8000-000000000001';
function request(path: string, body: unknown, origin = 'https://arc.example') {
  return new Request(`https://arc.example${path}`, {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}
beforeEach(() => {
  vi.stubEnv('NEXTAUTH_URL', 'https://arc.example');
  vi.stubEnv('STRIPE_SECRET_KEY', '');
  vi.stubEnv('TURNSTILE_SITE_KEY', '');
  vi.stubEnv('TURNSTILE_SECRET_KEY', '');
  vi.stubEnv('CONTACT_EMAIL', 'private@example.com');
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('support request validation', () => {
  it.each([
    ['5', 500],
    ['0.50', 50],
    ['7.35', 735],
    ['999999.99', 99999999],
  ])('parses %s USD exactly as %s cents', (input, cents) => expect(tipCents(input)).toBe(cents));
  it.each(['-5', '0', '0.49', '5.001', '1e3', 'Infinity', '1000000', '', 5])(
    'rejects invalid amount %s',
    (value) => expect(() => tipCents(value)).toThrow(),
  );
  it('keeps contact details and secrets out of public configuration and fails closed without verification', async () => {
    expect(await config().json()).toEqual({ stripeConfigured: false, turnstileSiteKey: null });
    const response = await contact(request('/api/contact', { token: 'unverified' }));
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain('private@example.com');
    expect(response.headers.get('cache-control')).toContain('no-store');
  });
  it('blocks cross-origin contact and checkout before contacting providers', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    expect(
      (await contact(request('/api/contact', { token: 'x' }, 'https://other.example'))).status,
    ).toBe(403);
    expect(
      (
        await checkout(
          request('/api/tips/checkout', { amount: '5', requestId: id }, 'https://other.example'),
        )
      ).status,
    ).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it.each([
    { success: false, hostname: 'arc.example', action: 'contact_email' },
    { success: true, hostname: 'other.example', action: 'contact_email' },
    { success: true, hostname: 'arc.example', action: 'other' },
    { success: true },
  ])('rejects failed, expired or mismatched Turnstile proof %#', async (proof) => {
    vi.stubEnv('TURNSTILE_SITE_KEY', 'public-key');
    vi.stubEnv('TURNSTILE_SECRET_KEY', 'private-secret');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(proof)));
    const response = await contact(request('/api/contact', { token: 'proof' }));
    expect(response.status).toBe(403);
    expect(await response.text()).not.toContain('private@example.com');
  });
  it('reveals email only after provider verification of the correct hostname and action', async () => {
    vi.stubEnv('TURNSTILE_SITE_KEY', 'public-key');
    vi.stubEnv('TURNSTILE_SECRET_KEY', 'private-secret');
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        Response.json({ success: true, hostname: 'arc.example', action: 'contact_email' }),
      );
    vi.stubGlobal('fetch', fetchMock);
    expect(await config().json()).toEqual({
      stripeConfigured: false,
      turnstileSiteKey: 'public-key',
    });
    const response = await contact(request('/api/contact', { token: 'proof' }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ email: 'private@example.com' });
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('https://challenges.cloudflare.com/turnstile/v0/siteverify');
    expect(options.body.get('secret')).toBe('private-secret');
    expect(options.body.get('response')).toBe('proof');
  });
  it('does not create checkout while Stripe is unconfigured', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const response = await checkout(request('/api/tips/checkout', { amount: '5', requestId: id }));
    expect(response.status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it('creates hosted checkout with the exact selected amount and server-controlled return URLs', async () => {
    vi.stubEnv('STRIPE_SECRET_KEY', 'sk_test_private');
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        Response.json({ url: 'https://checkout.stripe.com/c/pay/cs_test_example' }),
      );
    vi.stubGlobal('fetch', fetchMock);
    const response = await checkout(
      request('/api/tips/checkout', { amount: '7.35', requestId: id }),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      url: 'https://checkout.stripe.com/c/pay/cs_test_example',
    });
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.stripe.com/v1/checkout/sessions');
    expect(options.headers.authorization).toBe('Bearer sk_test_private');
    expect(options.headers['idempotency-key']).toBe(`arc-tip-${id}`);
    expect(options.body.get('line_items[0][price_data][unit_amount]')).toBe('735');
    expect(options.body.get('line_items[0][price_data][currency]')).toBe('usd');
    expect(options.body.get('success_url')).toBe('https://arc.example/?tip=return#support');
  });
  it('rejects tampered amounts and client-supplied payment redirects', async () => {
    vi.stubEnv('STRIPE_SECRET_KEY', 'sk_test_private');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    expect(
      (await checkout(request('/api/tips/checkout', { amount: '-1', requestId: id }))).status,
    ).toBe(400);
    expect(
      (
        await checkout(
          request('/api/tips/checkout', {
            amount: '5',
            requestId: id,
            success_url: 'https://evil.example',
          }),
        )
      ).status,
    ).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it('hides provider failures and refuses unexpected checkout destinations', async () => {
    vi.stubEnv('STRIPE_SECRET_KEY', 'sk_test_private');
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({ error: { message: 'private provider detail' } }, { status: 400 }),
      )
      .mockResolvedValueOnce(Response.json({ url: 'https://evil.example/pay' }));
    vi.stubGlobal('fetch', fetchMock);
    for (let attempt = 0; attempt < 2; attempt++) {
      const response = await checkout(
        request('/api/tips/checkout', { amount: '5', requestId: id }),
      );
      expect(response.status).toBe(503);
      const body = await response.text();
      expect(body).not.toMatch(/private provider detail|evil.example|sk_test_private/);
    }
  });
});

describe('spin preference precedence', () => {
  it.each([
    ['system', true, true],
    ['system', false, false],
    ['full', true, false],
    ['full', false, false],
    ['skip', true, true],
    ['skip', false, true],
  ] as const)('%s with system reduce=%s skips=%s', (preference, system, expected) =>
    expect(shouldSkipSpins(preference, system)).toBe(expected),
  );
});
