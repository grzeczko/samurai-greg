import { test, expect } from '@playwright/test';
import { mockGameApi } from './helpers/experience.js';

const cinematicRequest = /\/parallax\/assets\/|\/src\/parallax\/(?:ParallaxExperience|engine\/)|ParallaxExperience-/;
const gameRequest = /GameContainer[.-]|\/src\/game\/|\/assets\/(?:characters|sounds)\//;
const mobileOpening = '.mobile-opening';
const play = page => page.getByRole('navigation', { name: 'Primary', exact: true }).getByRole('button', { name: 'Play Game', exact: true });

test.beforeEach(({ isMobile }) => {
  test.skip(!isMobile, 'Requires phone touch and screen emulation');
});

test('mobile portfolio stays static through rotation and loads Phaser only on request', async ({ page }) => {
  const requests = [];
  page.on('request', request => requests.push(request.url()));
  await page.addInitScript(() => {
    window.__graphicsCalls = 0;
    for (const prototype of [HTMLCanvasElement.prototype, globalThis.OffscreenCanvas?.prototype].filter(Boolean)) {
      const getContext = prototype.getContext;
      prototype.getContext = function (...args) {
        window.__graphicsCalls++;
        return getContext.apply(this, args);
      };
    }
  });
  await mockGameApi(page);
  await page.goto('/');
  await expect(page.locator(mobileOpening).getByRole('heading', { name: 'SAMURAI GREG', exact: true })).toBeVisible();
  await expect(page.locator(`${mobileOpening} img`)).toHaveJSProperty('complete', true);
  expect(await page.locator(`${mobileOpening} img`).evaluate(img => img.naturalWidth)).toBe(960);
  await page.getByRole('region', { name: 'Featured In' }).scrollIntoViewIfNeeded();
  expect(await page.evaluate(() => scrollY)).toBeGreaterThan(0);
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.locator(mobileOpening)).toBeVisible();
  await expect(page.locator('canvas, .sg-parallax')).toHaveCount(0);
  expect(await page.evaluate(() => window.__graphicsCalls)).toBe(0);
  expect(requests.some(url => cinematicRequest.test(url) || gameRequest.test(url))).toBe(false);
  await play(page).click();
  await expect(page.locator('#phaser-container canvas')).toBeAttached();
  expect(requests.some(url => gameRequest.test(url))).toBe(true);
  await expect(page.locator('.objective-screen')).toBeVisible();
  await page.getByRole('button', { name: 'Back to portfolio', exact: true }).click();
  await expect(page.locator(mobileOpening)).toBeFocused();
  await expect(page.locator('.sg-parallax')).toHaveCount(0);
  expect(requests.some(url => cinematicRequest.test(url))).toBe(false);
});

test('mobile portfolio links remain usable when the game module fails', async ({ page }) => {
  await page.route(/GameContainer[.-]/, route => route.abort());
  await page.goto('/');
  await play(page).click();
  await expect(page.getByRole('heading', { name: 'The quest could not load' })).toBeVisible();
  await page.getByRole('button', { name: 'Back to portfolio', exact: true }).click();
  const opening = page.locator(mobileOpening);
  await expect(opening.getByRole('navigation', { name: 'Professional profiles' }).getByRole('link')).toHaveCount(3);
  const downloads = opening.locator('a[download]');
  await expect(downloads).toHaveCount(2);
  for (const link of await downloads.all()) {
    const response = await page.request.get(await link.getAttribute('href'));
    expect(response.ok()).toBe(true);
    expect((await response.body()).length).toBeGreaterThan(1000);
  }
  for (const [name, path] of [['View Resume', '/resume'], ['Press & Recognition', '/press'], ['Contact Me', '/contact']]) {
    await page.getByRole('navigation', { name: 'Primary', exact: true }).getByRole('link', { name, exact: true }).click();
    await expect(page).toHaveURL(url => url.pathname === path);
    await page.goBack();
    await expect(opening).toBeVisible();
  }
});
