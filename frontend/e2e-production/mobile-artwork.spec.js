import process from 'node:process';
import { devices, expect, test } from '@playwright/test';

test.use(devices['iPhone 13']);

test('failed mobile artwork opens the static story and a fresh intro can retry', async ({ page }) => {
  test.skip(process.env.VITE_PARALLAX_INTRO !== 'true', 'Requires the production cinematic build');

  let failRequest = true;
  await page.route('**/s5_01_sunset_sky.webp', route =>
    failRequest ? route.fulfill({ status: 503, body: '' }) : route.continue());
  await page.addInitScript(() => {
    const decode = HTMLImageElement.prototype.decode;
    window.artworkTrial = { pending: [], hold: true };
    HTMLImageElement.prototype.decode = function () {
      if (window.artworkTrial.hold && this.getAttribute('src')?.endsWith('/s5_01_sunset_sky.webp')) {
        return new Promise(resolve => window.artworkTrial.pending.push(resolve));
      }
      return decode.call(this);
    };
  });

  await page.goto('/');
  const stage = page.locator('#mobile-cinematic');
  const ready = stage.locator('[data-sg=loader].done');
  const rail = stage.locator('[data-sg=rail] button');
  await expect(ready).toBeAttached();
  await rail.nth(3).tap();
  await expect(page.getByText('The animated intro could not load.', { exact: false })).toBeVisible();
  await expect(stage).toHaveCount(0);
  await expect(page.locator('#story-transcript section')).toHaveCount(7);
  expect(await page.evaluate(() => window.artworkTrial.pending.length)).toBeGreaterThan(0);

  // The pending callbacks belong to the destroyed engine. A new intro can prepare its own artwork.
  failRequest = false;
  await page.evaluate(() => { window.artworkTrial.hold = false; });
  await page.getByRole('button', { name: 'Retry animated intro', exact: true }).tap();
  await expect(ready).toBeAttached();
  await rail.nth(4).tap();
  await page.evaluate(() => window.artworkTrial.pending.splice(0).forEach(resolve => resolve()));
  await expect(stage.locator('.chapter').nth(4)).toHaveClass(/\breading\b/);
});
