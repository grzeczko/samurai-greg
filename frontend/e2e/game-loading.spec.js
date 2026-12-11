import { expect, test } from '@playwright/test';
import { gameEntryScene, legacyIntroEnabled, mockGameApi, observeExperiences } from './helpers/experience.js';

const play = page => page.getByRole('navigation', { name: 'Primary', exact: true })
  .getByRole('button', { name: 'Play Game', exact: true });
const closeFullscreen = page => page.getByRole('button', { name: 'Close fullscreen and return to inline game' });
const begin = page => page.getByRole('button', { name: 'BEGIN JOURNEY', exact: true });
const ready = page => page.waitForFunction(({ scene, legacyIntro }) => {
  const game = window.__testGame;
  return game?.scene.isActive(scene)
    && game.textures.exists('samurai-idle-sheet')
    && game.cache.audio.exists('sfx-game-bgm')
    && game.cache.audio.exists('sfx-title-bgm') === legacyIntro;
}, { scene: gameEntryScene, legacyIntro: legacyIntroEnabled });

test.beforeEach(async ({ page }) => {
  await mockGameApi(page);
  await observeExperiences(page);
});

for (const mode of ['native', 'inline', 'rejected']) {
  test(`cold game preload reaches the mission briefing during ${mode} entry`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'Desktop loading paths');
    if (mode !== 'native') {
      await page.addInitScript(() => {
        Element.prototype.requestFullscreen = () => Promise.reject(new DOMException('Fullscreen denied', 'NotAllowedError'));
        localStorage.setItem('samurai-greg-audio-settings', JSON.stringify({ muted: true, musicEnabled: false }));
      });
    }

    // Hold the first batch long enough to expose the viewport change during preload.
    let releaseAssets;
    const heldAssets = new Promise(resolve => { releaseAssets = resolve; });
    const firstAsset = page.waitForRequest(/\/assets\/characters\/.*\/IDLE\.png/);
    await page.route('**/assets/{characters,packs}/**', async route => {
      await heldAssets;
      await route.continue();
    });

    try {
      await page.goto('/');
      await play(page).click();
      if (mode === 'native') {
        await page.waitForFunction(() => document.fullscreenElement === document.documentElement);
      }
      await firstAsset;
      if (mode === 'inline') await closeFullscreen(page).click();
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
      if (mode === 'inline') {
        await expect(page.locator('.cinematic-home')).toHaveAttribute('data-experience', 'cinematic-active');
      } else {
        await expect(closeFullscreen(page)).toBeVisible();
      }
    } finally {
      releaseAssets();
    }

    await ready(page);
    if (mode === 'inline') await page.locator('#quest-game').scrollIntoViewIfNeeded();
    await expect(begin(page)).toBeEnabled();
    await expect.poll(() => page.evaluate(() => window.__testGame.loop.running)).toBe(true);
    if (mode !== 'inline') await closeFullscreen(page).click();
    const title = page.getByRole('button', { name: 'View Title Screen', exact: true });
    if (legacyIntroEnabled) {
      await title.click();
      await expect(page.locator('#quest-game')).toBeFocused();
      await page.keyboard.press('Enter', { delay: 80 });
    } else {
      await expect(title).toHaveCount(0);
      await page.locator('#quest-game').focus();
      await page.keyboard.press('Enter');
      await page.keyboard.press('Space');
      await expect(begin(page)).toBeEnabled();
      await expect(page.getByText('Begin the Quest on the title screen')).toHaveCount(0);
      expect(await page.evaluate(() => Object.hasOwn(window.__testGame.scene.keys, 'TitleScene'))).toBe(false);
    }
    await begin(page).click();
    await page.waitForFunction(() => window.__testGame?.scene.keys.Level1?.isGameActive);
    if (legacyIntroEnabled) {
      await expect(closeFullscreen(page)).toBeVisible();
      await closeFullscreen(page).click();
    }
    await play(page).click();
    await expect(closeFullscreen(page)).toBeVisible();
    expect(await page.evaluate(() => window.__gameBoots)).toBe(1);
  });
}

for (const failure of ['missing sprite', 'invalid audio']) {
  test(`a required ${failure} offers Retry game and opens the briefing on retry`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'Run each recovery case on desktop engines');
    const patterns = {
      'missing sprite': /\/assets\/characters\/.*FULL_Samurai.*\/IDLE\.png/,
      'invalid audio': /\/assets\/music\/ebunny-samurai-loop-370026\.mp3/,
    };
    const pattern = patterns[failure];
    await page.route(pattern, route => route.fulfill(failure === 'missing sprite'
      ? { status: 404, body: 'Asset not found' }
      : { status: 200, contentType: 'audio/mpeg', body: 'Invalid MP3' }));
    await page.goto('/');
    await play(page).click();
    await expect(page.getByRole('alert').getByRole('heading', { name: 'The quest could not load' })).toBeVisible();
    await expect(begin(page)).toHaveCount(0);
    await page.unroute(pattern);
    await page.getByRole('button', { name: 'Retry game', exact: true }).click();
    await ready(page);
    await begin(page).click();
    await page.waitForFunction(() => window.__testGame?.scene.keys.Level1?.isGameActive);
    expect(await page.evaluate(() => window.__gameBoots)).toBe(2);
  });
}

test('cold mobile game loads, rotates, and starts with touch controls', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Mobile rotation and touch');
  await page.goto('/');
  await play(page).tap();
  await ready(page);
  await expect(page.getByRole('heading', { name: /Rotate your device/ })).toBeVisible();
  if (!legacyIntroEnabled) await expect(page.getByRole('button', { name: 'View Title Screen' })).toHaveCount(0);
  const { width, height } = page.viewportSize();
  await page.setViewportSize({ width: height, height: width });
  await begin(page).tap();
  await page.waitForFunction(() => window.__testGame?.scene.keys.Level1?.isGameActive);
  await expect(page.getByRole('button', { name: 'Move right', exact: true })).toBeVisible();
});
