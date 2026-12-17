import { expect, test } from '@playwright/test';
import { BASE_PATH } from '../vite.config';

test('the app links a web manifest scoped to the Pages path, with name, icons and theme color', async ({
  page,
  request,
}) => {
  await page.goto('./');

  const manifestHref = await page.locator('link[rel="manifest"]').getAttribute('href');
  expect(manifestHref).toBeTruthy();

  const manifestUrl = new URL(manifestHref!, page.url());
  const response = await request.get(manifestUrl.href);
  expect(response.ok()).toBe(true);
  const manifest = await response.json();

  expect(manifest.name).toBe('Property Planner');
  expect(manifest.short_name).toBeTruthy();
  expect(manifest.display).toBe('standalone');
  expect(manifest.theme_color).toMatch(/^#[0-9a-f]{6}$/i);
  expect(manifest.scope).toBe(BASE_PATH);
  expect(manifest.start_url).toBe(BASE_PATH);

  // Chrome's install criteria need a 192px and a 512px icon.
  const sizes = (manifest.icons as { sizes: string }[]).map((icon) => icon.sizes);
  expect(sizes).toEqual(expect.arrayContaining(['192x192', '512x512']));
  for (const icon of manifest.icons as { src: string }[]) {
    const iconResponse = await request.get(new URL(icon.src, manifestUrl).href);
    expect(iconResponse.ok(), icon.src).toBe(true);
  }

  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', manifest.theme_color);
});

test('after the first visit, the app loads offline', async ({ page, context }) => {
  await page.goto('./');
  await page.evaluate(() => navigator.serviceWorker.ready);
  // The first visit is not yet controlled; reload until the worker serves the page.
  await expect
    .poll(
      async () => {
        if (await page.evaluate(() => !!navigator.serviceWorker.controller)) return true;
        await page.reload();
        return page.evaluate(() => !!navigator.serviceWorker.controller);
      },
      { timeout: 20_000 },
    )
    .toBe(true);

  await context.setOffline(true);
  const response = await page.reload();
  expect(response?.ok()).toBe(true);
  await expect(page.locator('canvas')).toBeVisible();
  await context.setOffline(false);
});
