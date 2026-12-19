import { expect, test } from '@playwright/test';

test('the configured JFritts video loads on request with an official watch link', async ({
  page,
}) => {
  await page.route('https://www.youtube-nocookie.com/embed/**', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><title>Video test frame</title>',
    }),
  );
  await page.goto('/');
  const featured = page.locator('.featured-video:visible');
  const thumbnail = featured.getByRole('img', {
    name: 'Thumbnail for This Will END the FREE KIT Epidemic! by JFritts Games',
  });
  await expect(thumbnail).toBeVisible();
  await expect
    .poll(() =>
      thumbnail.evaluate(
        (img) => img instanceof HTMLImageElement && img.complete && img.naturalWidth >= 480,
      ),
    )
    .toBe(true);
  await expect(featured.locator('iframe')).toHaveCount(0);
  await expect(page.locator('.thanks-video-label:visible')).toContainText(
    'This Will END the FREE KIT Epidemic!',
  );
  await expect(page.getByRole('link', { name: 'Watch on YouTube' })).toHaveAttribute(
    'href',
    'https://www.youtube.com/watch?v=HHL75bBPtGc',
  );
  await featured
    .getByRole('button', { name: 'Play This Will END the FREE KIT Epidemic! by JFritts Games' })
    .click();
  await expect(featured.locator('iframe')).toHaveAttribute(
    'src',
    'https://www.youtube-nocookie.com/embed/HHL75bBPtGc?autoplay=1',
  );
  await expect(featured.locator('iframe')).toHaveAttribute(
    'title',
    'JFritts Games — This Will END the FREE KIT Epidemic!',
  );
  await expect(featured).toHaveAttribute('aria-busy', 'false');
});
