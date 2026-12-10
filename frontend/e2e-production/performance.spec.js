import process from 'node:process';
import { gzipSync } from 'node:zlib';
import { devices, expect, test } from '@playwright/test';

const routes = ['/resume', '/press', '/hall-of-fame', '/contact'];

test('Hall of Fame rankings stay anchored when the initial archive is empty', async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 823 });
  const { promise, resolve } = Promise.withResolvers();
  await page.route(/\/api\/high-scores\?.*view=chronicle/, async route => {
    await promise;
    await route.fulfill({ json: { success: true, scores: [], next_page: null, statistics: {} } });
  });

  const body = page.locator('.chronicle-body');
  const top = () => body.evaluate(element => element.getBoundingClientRect().top);
  try {
    await page.goto('/hall-of-fame');
    await expect(body.getByRole('status')).toHaveClass(/chronicle-body--loading/);
    await page.evaluate(() => document.fonts.ready);
    const loadingTop = await top();
    resolve();
    await expect(page.getByRole('heading', { name: 'Quest Rankings' })).toBeVisible();
    expect(await top()).toBe(loadingTop);
  } finally {
    resolve();
  }
});

test('standalone pages stay within their first-party bundle budgets', async ({ page, baseURL }) => {
  test.setTimeout(60_000);
  const origin = new URL(baseURL).origin;
  await page.route('**/recaptcha/**', route => route.abort());
  await page.route(/\/api\/high-scores\?.*view=chronicle/, route => route.fulfill({
    json: { success: true, scores: [], next_page: null, statistics: { recorded_runs: 0, perfect_collections: 0 } },
  }));

  const seen = new Set();
  page.on('request', request => {
    const url = new URL(request.url());
    if (url.origin === origin) seen.add(url.pathname);
  });

  for (const path of routes) {
    seen.clear();
    await page.goto(path);
    await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const requested = [...seen];
    expect(requested.filter(url => /\/(?:CinematicHome|ParallaxExperience|GameContainer)-|\/parallax\/(?!mobile\/s6_06_temple_gate_stairs\.webp$)|\.(?:mp3|wav)(?:$|\?)/.test(url))).toEqual([]);
    expect(requested.length).toBeLessThanOrEqual(22);
    const entry = requested.find(url => /\/assets\/index-[\w-]+\.js$/.test(url));
    expect(entry).toBeTruthy();
    const script = await page.request.get(entry);
    expect(gzipSync(await script.body()).byteLength).toBeLessThanOrEqual(125 * 1024);
  }
});

test('the mobile opening prioritizes only its own artwork and starts without game audio', async ({ browser, baseURL }) => {
  test.skip(process.env.VITE_PARALLAX_INTRO !== 'true', 'Requires the cinematic build');
  const context = await browser.newContext({ ...devices['iPhone 13'], baseURL });
  const page = await context.newPage();
  const seen = new Set();
  page.on('request', request => seen.add(new URL(request.url()).pathname));
  try {
    await page.goto('/');
    await expect(page.locator('.sg-parallax--mobile-dom [data-sg="loader"]')).toHaveClass(/\bdone\b/, { timeout: 15_000 });
    const opening = [...seen].filter(url => /^\/parallax\/(?:mobile(?:-balanced|-low)?|assets)\/(?:s1_|char_)/.test(url));
    expect(opening.length).toBeGreaterThanOrEqual(10);
    const assetResponses = await Promise.all(opening.map(url => page.request.get(url)));
    const sizes = await Promise.all(assetResponses.map(async response => (await response.body()).byteLength));
    expect(sizes.reduce((sum, size) => sum + size, 0)).toBeLessThan(700 * 1024);
    expect([...seen].filter(url => /\/parallax\/(?:mobile(?:-balanced|-low)?|assets)\/s[2-7]_|\/GameContainer-|\.(mp3|wav)$/.test(url))).toEqual([]);
  } finally {
    await context.close();
  }
});
