import { expect, test } from '@playwright/test';

test('the app loads and shows a 3D canvas with no console errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));

  const response = await page.goto('./');
  expect(response?.ok()).toBe(true);

  const canvas = page.locator('canvas');
  await expect(canvas).toBeVisible();

  const hasWebGL = await canvas.evaluate(
    (el) => !!((el as HTMLCanvasElement).getContext('webgl2') ?? (el as HTMLCanvasElement).getContext('webgl')),
  );
  expect(hasWebGL).toBe(true);

  // Give the render loop a moment to surface any runtime errors.
  await page.waitForTimeout(1000);
  expect(errors).toEqual([]);
});
