import { expect, test } from '@playwright/test';

test('the app loads with a 3D canvas and the property setup, and no console errors', async ({ page }) => {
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

  // A new project opens the property setup on its first step.
  const setup = page.getByRole('dialog', { name: 'Property setup' });
  await expect(setup).toBeVisible();
  await expect(setup.getByText('Step 1 of 4')).toBeVisible();

  // Give the render loop a moment to surface any runtime errors.
  await page.waitForTimeout(1000);
  expect(errors).toEqual([]);
});
