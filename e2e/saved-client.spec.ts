import { test, expect } from '@playwright/test';

test('signed-in clients save, rename, edit, and delete only randomizer rules', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const id = '00000000-0000-4000-8000-000000000001';
  type RecordValue = {
    id: string;
    kind: 'preset';
    name: string;
    data: { slots: unknown[] };
    createdAt: string;
    updatedAt: string;
  };
  let record: RecordValue | null = null;
  await page.route('**/api/account', (route) =>
    route.fulfill({
      json: {
        configured: true,
        authMode: 'github',
        methods: { emailPassword: false, google: false, github: true },
        user: { id: 'account-a', name: 'Test', email: null },
      },
    }),
  );
  await page.route('**/api/saved**', async (route) => {
    const request = route.request();
    const method = request.method();
    if (method === 'GET') {
      await route.fulfill({ json: { records: record ? [record] : [] } });
      return;
    }
    if (method === 'DELETE') {
      record = null;
      await route.fulfill({ json: { deleted: true } });
      return;
    }
    const body = request.postDataJSON();
    expect(body.kind).toBe('preset');
    expect(body.data?.entries).toBeUndefined();
    record = {
      id,
      kind: 'preset',
      name: body.name ?? record!.name,
      data: body.data ?? record!.data,
      createdAt: '2026-12-19T12:00:00.000Z',
      updatedAt: '2026-12-19T12:00:00.000Z',
    };
    await route.fulfill({ status: method === 'POST' ? 201 : 200, json: { record } });
  });
  await page.goto('/custom');
  await page.getByRole('button', { name: 'Start with a full kit' }).click();
  await page.getByLabel('Name', { exact: true }).fill('My rules');
  await page.getByRole('button', { name: 'Save randomizer', exact: true }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Saved to My Randomizers' }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'View My Randomizers', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'My rules', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Roll randomizer', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/custom/roll\\?id=${id}$`));
  await expect(
    page.getByLabel('Your custom randomizer result is ready', { exact: true }),
  ).toBeVisible();
  await expect(page.locator('.preset-slot')).toHaveCount(0);
  await page.getByRole('button', { name: 'Edit randomizer', exact: true }).click();
  await expect(page.locator('.preset-slot')).toHaveCount(7);
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('My rules');
  await page
    .getByRole('navigation')
    .getByRole('link', { name: 'My Randomizers', exact: true })
    .click();
  await page.getByRole('button', { name: 'Rename My rules', exact: true }).click();
  await page.getByLabel('New name', { exact: true }).fill('Changed rules');
  await page.getByRole('button', { name: 'Save new name' }).click();
  await expect(page.getByRole('heading', { name: 'Changed rules', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Edit', exact: true }).click();
  await expect(page.locator('.preset-slot')).toHaveCount(7);
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Changed rules');
  await page
    .getByRole('navigation')
    .getByRole('link', { name: 'My Randomizers', exact: true })
    .click();
  await page.getByRole('button', { name: 'Delete Changed rules', exact: true }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Changed rules', exact: true })).toHaveCount(0);
});
