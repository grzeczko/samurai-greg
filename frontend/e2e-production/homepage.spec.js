import process from 'node:process';
import { test, expect } from '@playwright/test';

test('production flag, navigation, metadata, downloads and playable fallback', async ({ page }) => {
  const enabled = process.env.VITE_PARALLAX_INTRO === 'true';
  await page.route('**/api/**', route => route.fulfill({ json: { data: [] } }));
  const scripts = []; page.on('request', request => { if (request.resourceType() === 'script') scripts.push(request.url()); });
  await page.goto('/');
  await expect(page.locator('.sg-parallax')).toHaveCount(enabled ? 1 : 0);
  await expect(page.getByRole('heading', { name: 'SAMURAI GREG', exact: true, level: 1 })).toBeVisible();
  await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', 'https://rzeczko.com');
  await expect(page.locator('meta[property="og:title"]')).toHaveCount(1);
  await expect(page.locator('meta[name="twitter:title"]')).toHaveCount(1);
  await expect(page.locator('script[type="application/ld+json"]')).not.toBeEmpty();
  for (const link of await page.locator('a[download]').all()) expect((await page.request.get(await link.getAttribute('href'))).ok()).toBe(true);
  if (enabled) {
    await expect(page.locator('#phaser-container canvas')).toHaveCount(0);
    expect(scripts.some(url => /GameContainer-/.test(url))).toBe(false);
    await page.getByRole('button', { name: 'Skip Intro / Play Game' }).click();
    await expect(page.locator('.objective-screen')).toBeVisible();
  }
  await expect(page.locator('#phaser-container canvas')).toBeVisible();
  expect(await page.evaluate(() => '__intro' in window || '__qaIntro' in window)).toBe(false);
  await page.getByRole('navigation', { name: 'Primary', exact: true }).locator('a[href="/resume"]').click();
  await expect(page).toHaveURL(/\/resume$/);
});
