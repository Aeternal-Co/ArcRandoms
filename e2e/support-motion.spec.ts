import { expect, test } from '@playwright/test';

test('desktop users can override system reduced motion with real five-second spins', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/kits/green');
  await expect(page.getByLabel('Your complete kit is ready', { exact: true })).toBeVisible();
  await expect(page.getByText(/Your system reduces motion/)).toBeVisible();
  await expect(page.locator('.parallel-wheel')).toHaveCount(0);
  await page.getByLabel('Spin animations', { exact: true }).selectOption('full');
  await page.getByRole('button', { name: 'Reroll the entire kit', exact: true }).click();
  await expect(page.locator('.parallel-wheel')).toHaveCount(6);
  const strip = page.locator('.case-strip').first();
  expect(await strip.evaluate((el) => getComputedStyle(el).animationDuration)).toBe('5s');
  const initial = await strip.evaluate((el) => getComputedStyle(el).transform);
  await expect.poll(() => strip.evaluate((el) => getComputedStyle(el).transform)).not.toBe(initial);
  await page.getByRole('button', { name: 'Skip reveal', exact: true }).click();
  await page.reload();
  await expect(page.getByLabel('Spin animations', { exact: true })).toHaveValue('full');
  await expect(page.locator('.parallel-wheel')).toHaveCount(6);
  await page.getByLabel('Spin animations', { exact: true }).selectOption('skip');
  await expect(page.getByLabel('Your complete kit is ready', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Reroll the entire kit', exact: true }).click();
  await expect(page.locator('.parallel-wheel')).toHaveCount(0);
});

test('contact email is revealed only after a successful verification interaction', async ({
  page,
}) => {
  let checks = 0;
  await page.route('**/api/support', (route) =>
    route.fulfill({ json: { stripeConfigured: false, turnstileSiteKey: 'browser-key' } }),
  );
  await page.route('https://challenges.cloudflare.com/turnstile/v0/api.js*', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `window.turnstile={render:function(el,options){const button=document.createElement('button');button.textContent='Verify I am human';button.onclick=function(){options.callback('browser-proof');};el.appendChild(button);return 'widget';},remove:function(){}};`,
    }),
  );
  await page.route('**/api/contact', (route) => {
    expect(route.request().postDataJSON()).toEqual({ token: 'browser-proof' });
    checks++;
    return route.fulfill({ json: { email: 'Ryankane91@gmail.com' } });
  });
  await page.goto('/');
  expect((await page.request.get('/')).status()).toBe(200);
  expect(await page.content()).not.toContain('Ryankane91@gmail.com');
  await expect(page.getByRole('heading', { name: 'Ryan Kane', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Reveal email', exact: true }).click();
  expect(checks).toBe(0);
  await page.getByRole('button', { name: 'Verify I am human', exact: true }).click();
  await expect(
    page.getByRole('link', { name: 'Ryankane91@gmail.com', exact: true }),
  ).toHaveAttribute('href', 'mailto:Ryankane91@gmail.com');
  expect(checks).toBe(1);
});

test('tips default to five dollars and send a custom amount to hosted Stripe checkout', async ({
  page,
}) => {
  await page.route('**/api/support', (route) =>
    route.fulfill({ json: { stripeConfigured: true, turnstileSiteKey: null } }),
  );
  await page.route('**/api/tips/checkout', (route) => {
    const body = route.request().postDataJSON();
    expect(body.amount).toBe('7.35');
    expect(body.requestId).toMatch(/^[a-f0-9-]{36}$/);
    return route.fulfill({ json: { url: 'https://checkout.stripe.com/c/pay/cs_test_browser' } });
  });
  await page.route('https://checkout.stripe.com/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<h1>Hosted checkout test</h1>' }),
  );
  await page.goto('/');
  await expect(page.getByLabel('Tip amount USD')).toHaveValue('5');
  await expect(page.getByRole('button', { name: 'Buy me a coffee', exact: true })).toBeEnabled();
  await page.getByLabel('Tip amount USD').fill('7.35');
  await page.getByRole('button', { name: 'Buy me a coffee', exact: true }).click();
  await expect(page).toHaveURL('https://checkout.stripe.com/c/pay/cs_test_browser');
});

test('unconfigured support sections stay honest, keep email hidden and fit mobile', async ({
  page,
}) => {
  await page.route('**/api/support', (route) =>
    route.fulfill({ json: { stripeConfigured: false, turnstileSiteKey: null } }),
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Buy me a coffee', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Reveal email', exact: true })).toBeDisabled();
  await expect(page.getByText('Tips are not available yet. Check back soon.')).toBeVisible();
  expect(
    await page.evaluate(
      () =>
        document.getElementById('support')!.offsetTop <
        document.getElementById('contact')!.offsetTop,
    ),
  ).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(await page.content()).not.toContain('Ryankane91@gmail.com');
});
