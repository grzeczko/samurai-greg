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
    await expect(page.getByRole('region', { name: 'Featured In' }).getByRole('link')).toHaveAttribute('href', /phaser\.io\/news\//);
    expect(scripts.some(url => /GameContainer-/.test(url))).toBe(false);
    await page.getByRole('button', { name: 'Skip Intro / Play Game' }).click();
    await expect(page.locator('.objective-screen')).toBeVisible();
  }
  await expect(page.locator('#phaser-container canvas')).toBeVisible();
  expect(await page.evaluate(() => '__intro' in window || '__qaIntro' in window)).toBe(false);
  await page.getByRole('navigation', { name: 'Primary', exact: true }).locator('a[href="/resume"]').click();
  await expect(page).toHaveURL(/\/resume$/);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('GREGORY W. RZECZKO');
  await expect(page.getByRole('link', { name: 'Contact Me', exact: true })).toBeVisible();
  await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', 'https://rzeczko.com/resume');
  await page.goto('/contact');
  await expect(page.getByRole('heading', { name: 'Contact Gregory', level: 1 })).toBeVisible();
  await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', 'https://rzeczko.com/contact');

  for (const [path, type] of [['/robots.txt', /text\/plain/], ['/sitemap.xml', /xml/], ['/site.webmanifest', /json/], ['/samurai-greg-og.png', /image\/png/]]) {
    const response = await page.request.get(path);
    expect(response.ok()).toBe(true);
    expect(response.headers()['content-type']).toMatch(type);
  }
});
