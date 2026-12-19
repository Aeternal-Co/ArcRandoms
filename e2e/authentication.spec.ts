import { test, expect, type Page } from '@playwright/test';
const user = {
  id: 'test-neon-user',
  name: 'Raider',
  email: 'raider@example.test',
  emailVerified: true,
};

async function account(page: Page, signedIn: () => boolean = () => false) {
  await page.route('**/api/account', (route) =>
    route.fulfill({
      json: {
        configured: true,
        authMode: 'neon',
        methods: { emailPassword: true, google: true, github: false },
        user: signedIn() ? user : null,
      },
    }),
  );
  await page.route('**/api/saved*', (route) => route.fulfill({ json: { records: [] } }));
}

test('email signup, code verification, login, and logout use the auth SDK', async ({ page }) => {
  let signedIn = false;
  const called: string[] = [];
  await account(page, () => signedIn);
  await page.route('**/api/auth/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    called.push(path);
    if (path.endsWith('/sign-up/email'))
      return route.fulfill({ json: { token: null, user: { ...user, emailVerified: false } } });
    if (path.endsWith('/get-session')) return route.fulfill({ json: null });
    if (path.endsWith('/sign-in/email')) signedIn = true;
    if (path.endsWith('/sign-out')) signedIn = false;
    return route.fulfill({ json: { success: true, token: 'browser-test-only', user } });
  });
  await page.goto('/signup');
  await page.getByLabel('Name', { exact: true }).fill('Raider');
  await page.getByLabel('Email', { exact: true }).fill(user.email);
  await page.getByLabel('New password', { exact: true }).fill('a long test password');
  await page.getByLabel('Confirm password', { exact: true }).fill('a long test password');
  await page.getByRole('button', { name: 'Create account', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Verify your email' })).toBeVisible();
  await page.getByRole('button', { name: 'Send a new verification code' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'a new code' })).toBeVisible();
  await page.getByLabel('Verification code').fill('123456');
  await page.getByRole('button', { name: 'Verify email', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Sign in', exact: true })).toBeVisible();
  await page.getByLabel('Password', { exact: true }).fill('a long test password');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/my-randomizers$/);
  await expect(page.getByRole('button', { name: 'Sign Out', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Sign Out', exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('navigation').getByRole('link', { name: 'Sign In' })).toBeVisible();
  expect(called).toEqual(
    expect.arrayContaining([
      '/api/auth/sign-up/email',
      '/api/auth/email-otp/send-verification-otp',
      '/api/auth/email-otp/verify-email',
      '/api/auth/sign-in/email',
      '/api/auth/sign-out',
    ]),
  );
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(
    'a long test password',
  );
});

test('login errors are readable and signup passwords must match', async ({ page }) => {
  await account(page);
  let attempts = 0;
  await page.route('**/api/auth/**', async (route) => {
    attempts++;
    return route.fulfill({
      status: 401,
      json: { code: 'INVALID_EMAIL_OR_PASSWORD', message: 'private provider diagnostic' },
    });
  });
  await page.goto('/signin');
  await page.getByLabel('Email', { exact: true }).fill(user.email);
  await page.getByLabel('Password', { exact: true }).fill('wrong password');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.locator('.signin-card').getByRole('alert')).toHaveText(
    'Email or password is incorrect.',
  );
  const before = attempts;
  await page.getByRole('link', { name: 'Create an account', exact: true }).click();
  await page.getByLabel('Name', { exact: true }).fill('Raider');
  await page.getByLabel('Email', { exact: true }).fill(user.email);
  await page.getByLabel('New password', { exact: true }).fill('a long test password');
  await page.getByLabel('Confirm password', { exact: true }).fill('different password');
  await page.getByRole('button', { name: 'Create account', exact: true }).click();
  await expect(page.locator('.signin-card').getByRole('alert')).toHaveText(
    'Passwords do not match.',
  );
  expect(attempts).toBe(before);
});

test('password recovery sends a local return URL and consumes the reset token', async ({
  page,
}) => {
  await account(page);
  const bodies: Record<string, unknown>[] = [];
  await page.route('**/api/auth/**', async (route) => {
    bodies.push(route.request().postDataJSON());
    return route.fulfill({ json: { status: true } });
  });
  await page.goto('/forgot-password');
  await page.getByLabel('Email', { exact: true }).fill(user.email);
  await page.getByRole('button', { name: 'Send reset link' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'If an account exists' })).toBeVisible();
  expect(bodies[0].redirectTo).toBe(new URL('/reset-password', page.url()).href);
  await page.goto('/reset-password?token=test-reset-token');
  await page.getByLabel('New password', { exact: true }).fill('a new long test password');
  await page.getByLabel('Confirm password', { exact: true }).fill('a new long test password');
  await page.getByRole('button', { name: 'Save new password' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Password updated' })).toBeVisible();
  expect(bodies.at(-1)).toMatchObject({
    token: 'test-reset-token',
    newPassword: 'a new long test password',
  });
  await expect(page).toHaveURL(/\/reset-password$/);
});

test('Google sign-in uses the dedicated OAuth callback and auth forms fit mobile', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  let signedIn = false;
  await account(page, () => signedIn);
  let payload: Record<string, unknown> | undefined;
  await page.route('**/api/auth/sign-in/social', async (route) => {
    payload = route.request().postDataJSON();
    signedIn = true;
    return route.fulfill({
      json: { url: new URL('/auth/callback', route.request().url()).href, redirect: true },
    });
  });
  await page.goto('/signup');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await page.getByRole('button', { name: 'Continue with Google' }).click();
  await expect(page).toHaveURL(/\/my-randomizers$/);
  expect(payload?.provider).toBe('google');
  expect(String(payload?.callbackURL)).toMatch(/\/auth\/callback$/);
});
