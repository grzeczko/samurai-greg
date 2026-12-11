import { test, expect } from '@playwright/test';
import { exitFullscreenQuest, mockGameApi, primaryDestination } from './helpers/experience.js';

const cinematicRequest = /\/parallax\/(?:assets|mobile(?:-balanced|-low)?)\/|\/src\/parallax\/(?:ParallaxExperience|engine\/)|ParallaxExperience-/;
const gameRequest = /GameContainer[.-]|\/src\/game\/|\/assets\/(?:characters|sounds)\//;
const mobileOpening = '.mobile-opening';
const play = page => page.getByRole('navigation', { name: 'Primary', exact: true }).getByRole('button', { name: 'Play Game', exact: true });

test.beforeEach(({ isMobile }) => {
  test.skip(!isMobile, 'Requires phone touch and screen emulation');
});

for (const [orientation, viewport] of [
  ['portrait', { width: 320, height: 568 }],
  ['landscape', { width: 568, height: 320 }],
]) {
  test(`Explore More fits and scrolls to the portfolio in compact ${orientation}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/');
    await page.getByRole('button', { name: 'Begin the Journey', exact: true }).tap();
    const link = page.getByRole('link', { name: 'Explore More', exact: true });
    await expect(link).toHaveAttribute('href', '#cinematic-intro');
    await expect(link).toBeInViewport({ ratio: 1 });
    expect(await link.evaluate(element => {
      const range = document.createRange();
      range.selectNodeContents(element);
      const label = range.getBoundingClientRect();
      const target = element.getBoundingClientRect();
      return range.getClientRects().length === 1 && label.left >= target.left
        && label.right <= target.right && target.height >= 44 && target.width >= 44;
    })).toBe(true);

    await link.tap();
    await expect(page).toHaveURL(/#cinematic-intro$/);
    await expect(page.locator('#cinematic-intro')).toBeInViewport();
  });
}

test('one tap opens the mobile menu without changing audio or chapter progress', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('[data-sg=loader]')).toHaveClass('done');
  const header = page.locator('.portfolio-nav');
  const menu = header.getByRole('button', { name: 'Menu', exact: true });
  const audio = page.getByRole('button', { name: 'Background audio' });
  const progress = header.locator('[data-sg=progress] i');
  const openingProgress = await progress.evaluate(line => line.style.transform);
  const chapter = page.getByRole('button', { name: 'Darkness Falls', exact: true });
  await chapter.tap();
  await expect(chapter).toHaveAttribute('aria-current', 'step');
  const chapterProgress = await progress.evaluate(line => line.style.transform);
  expect(chapterProgress).not.toBe(openingProgress);
  await menu.tap();
  await expect(menu).toHaveAttribute('aria-expanded', 'true');
  await expect(audio).toHaveAttribute('aria-pressed', 'false');
  await expect(chapter).toHaveAttribute('aria-current', 'step');
  const panel = header.locator('.portfolio-nav-links');
  await expect(panel.getByRole('link', { name: 'Hall of Fame', exact: true })).toHaveAttribute('href', '/hall-of-fame');
  const [panelBox, audioBox] = await Promise.all([panel.boundingBox(), audio.boundingBox()]);
  expect(panelBox.x + panelBox.width).toBeLessThan(audioBox.x);
  for (const link of await panel.getByRole('link').all()) {
    const box = await link.boundingBox();
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.width).toBeGreaterThanOrEqual(44);
  }

  await header.getByRole('link', { name: /Samurai Greg, return/ }).tap();
  await expect(menu).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('#mobile-cinematic')).toBeFocused();
  await expect.poll(() => progress.evaluate(line => line.style.transform)).toBe(openingProgress);
  await expect(audio).toHaveAttribute('aria-pressed', 'false');
  await menu.tap();
  await panel.getByRole('link', { name: 'Press & Recognition' }).tap();
  await expect(page).toHaveURL(/\/press$/);
  await expect(menu).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByRole('heading', { name: 'Press & Recognition', level: 1 })).toBeFocused();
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
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mockGameApi(page);
  await page.goto('/');
  await expect(page.locator(mobileOpening).getByRole('heading', { name: 'SAMURAI GREG', exact: true })).toBeVisible();
  await expect(page.locator(`${mobileOpening} img`)).toHaveJSProperty('complete', true);
  expect(await page.locator(`${mobileOpening} img`).evaluate(img => img.naturalWidth)).toBe(960);
  await page.getByRole('button', { name: 'Begin the Journey', exact: true }).click();
  const transcript = page.locator('#story-transcript');
  await expect(transcript.locator('summary')).toBeFocused();
  await expect(transcript.getByRole('heading', { name: 'Chapter VII · Enter the Game' })).toBeVisible();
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
  await exitFullscreenQuest(page);
  await page.getByRole('button', { name: 'Back to portfolio', exact: true }).click();
  await expect(page.locator(mobileOpening)).toBeFocused();
  await expect(page.locator('.sg-parallax')).toHaveCount(0);
  expect(requests.some(url => cinematicRequest.test(url))).toBe(false);
});

test('mobile portfolio links remain usable when the game module fails', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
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
  for (const [name, path] of [['Résumé', '/resume'], ['Press & Recognition', '/press'], ['Contact', '/contact']]) {
    await (await primaryDestination(page, name)).click();
    await expect(page).toHaveURL(url => url.pathname === path);
    await page.goBack();
    await expect(opening).toBeVisible();
  }
});

test('phone restores the DOM story with progressive art and keeps Phaser lazy', async ({ page }) => {
  test.setTimeout(90000);
  const requests = [];
  page.on('request', request => requests.push(new URL(request.url()).pathname));
  await page.addInitScript(() => {
    window.__introContexts = [];
    window.__cloakDraws = 0;
    const drawImage = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function (...args) {
      if (this.canvas.classList.contains('cloak-fallback')) window.__cloakDraws++;
      return drawImage.apply(this, args);
    };
    for (const prototype of [HTMLCanvasElement.prototype, globalThis.OffscreenCanvas?.prototype].filter(Boolean)) {
      const getContext = prototype.getContext;
      prototype.getContext = function (kind, ...args) {
        window.__introContexts.push(kind);
        return getContext.call(this, kind, ...args);
      };
    }
  });
  await mockGameApi(page);
  await page.goto('/');
  const align = () => page.locator('.sg-parallax').evaluate(element => element.scrollIntoView({ block: 'start', behavior: 'instant' }));
  await expect(page.locator('[data-sg=loader]')).toHaveClass('done');
  const story = page.locator('.sg-parallax');
  const opening = await page.evaluate(() => ({
    stageTop: document.querySelector('.mobile-cinematic').getBoundingClientRect().top,
    headerBottom: document.querySelector('.portfolio-nav').getBoundingClientRect().bottom,
    cueBottom: document.querySelector('[data-sg=chapter-guide]').getBoundingClientRect().bottom,
  }));
  expect(Math.abs(opening.stageTop - opening.headerBottom)).toBeLessThan(2);
  expect(opening.cueBottom).toBeLessThan(await page.evaluate(() => innerHeight));
  await expect(story.getByText('Scroll or swipe, use the arrows, or select a chapter.', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Explore More', exact: true })).toBeInViewport();
  const rail = story.locator('[data-sg=rail] button');
  await expect(story.locator('.cloak-fallback')).toBeVisible();
  const cloakDraws = await page.evaluate(() => window.__cloakDraws);
  await expect.poll(() => page.evaluate(() => window.__cloakDraws)).toBeGreaterThan(cloakDraws);
  await expect(story.locator('.drift').first()).toHaveCSS('animation-play-state', 'running');
  await expect(story.locator('.fx-flow .fx-band').first()).toHaveCSS('animation-play-state', 'running');
  await expect(story.locator('img[src*="s1_02_clouds_dark"]')).toHaveCount(1);
  await expect(story.locator('canvas.nyc-lights, canvas.cloak-fallback, canvas[data-sg=particles]')).toHaveCount(3);
  expect(requests.some(url => /s[567]_(?:0|1)/.test(url))).toBe(false);

  // WebKit lacks a native swipe driver. Verify the engine consumes only an
  // aligned story swipe with the same cancelable touch events as its listener.
  const swipe = (start, end) => story.evaluate((element, [a, b]) => {
    const touch = clientY => ({ identifier: 1, target: element, clientX: 160, clientY });
    const dispatch = (type, touches, changedTouches = []) => {
      const event = new Event(type, { bubbles: true, cancelable: true });
      Object.defineProperties(event, { touches: { value: touches }, changedTouches: { value: changedTouches } });
      element.dispatchEvent(event);
      return event.defaultPrevented;
    };
    dispatch('touchstart', [touch(a)]);
    const consumed = dispatch('touchmove', [touch(b)]);
    dispatch('touchend', [], [touch(b)]);
    return consumed;
  }, [start, end]);
  expect(await swipe(390, 190)).toBe(true);
  await expect(story.locator('.chapter').nth(0)).toHaveClass(/\bon\b/);
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await page.setViewportSize({ width: 844, height: 390 });
  await align();
  for (const index of [1, 2, 3, 4, 5]) {
    await rail.nth(index).click();
    await expect(story.locator('.chapter').nth(index)).toHaveClass(/\bon\b/, { timeout: 8000 });
    if (index === 2) await expect(story.locator('img[src*="s3_beam_"]')).toHaveCount(5);
    if (index === 3) {
      await expect(story.locator('[data-sg=set-w1] .fx-shade')).toBeAttached();
      await expect(story.locator('img[src="/parallax/mobile-balanced/s4_04_demon_samurai.webp"]')).toBeVisible();
      expect(requests.some(url => /s4_03_storm_sky_lightning/.test(url))).toBe(false);
    }
  }
  await expect(story.locator('img[src*="s6_08_golden_resume"]')).toBeVisible();
  await expect(story.locator('img[src*="s1_08_far_mountains"]')).toHaveCount(0);
  await expect(story.locator('img[src*="s4_04_demon_samurai"]')).toHaveCount(0);
  await rail.nth(3).click();
  await expect(story.locator('.chapter').nth(3)).toHaveClass(/\bon\b/, { timeout: 10000 });
  await expect(story.locator('img[src="/parallax/mobile-balanced/s4_04_demon_samurai.webp"]')).toBeVisible();
  await expect(story.locator('img[src*="s6_08_golden_resume"]')).toHaveCount(0);
  await page.setViewportSize({ width: 750, height: 342 });
  await align();
  await rail.nth(6).click();
  await story.getByRole('button', { name: 'Draw Your Sword', exact: true }).tap();
  await expect(story.locator('[data-sg=worldB]')).toBeAttached({ timeout: 12000 });
  const finale = story.locator('[data-sg=finale]');
  await expect(finale.getByRole('heading', { name: 'Your Journey Begins', exact: true })).toBeVisible();
  await expect(finale.locator('.tag')).toBeInViewport({ ratio: 1 });
  await finale.getByRole('button', { name: 'Read the Full Story', exact: true }).tap({ trial: true });
  const enter = finale.getByRole('button', { name: 'Begin the Quest', exact: true });
  await expect(enter).toBeVisible();
  expect(await page.evaluate(() => window.__introContexts)).toEqual(expect.arrayContaining(['2d']));
  expect(await page.evaluate(() => window.__introContexts.some(kind => kind.includes('webgl')))).toBe(false);
  await expect(story.locator('canvas[data-sg-artwork], [data-sg=mist], .cloak-gl')).toHaveCount(0);
  expect(requests.some(url => url.endsWith('/s2_nyc_windows.webp'))).toBe(true);
  expect(requests.some(url => gameRequest.test(url))).toBe(false);

  await page.setViewportSize({ width: 844, height: 390 });
  await align();
  const quest = page.locator('#quest-section');
  const questOffset = await quest.evaluate(element => element.offsetTop);
  await enter.click();
  await expect(page.locator('#phaser-container canvas')).toBeAttached();
  expect(await quest.evaluate(element => element.offsetTop)).toBe(questOffset);
  await expect(story).toHaveCount(0);
  await page.getByRole('navigation', { name: 'Game options' }).getByRole('button', { name: 'Replay Intro', exact: true }).click();
  await expect(story.locator('[data-sg=loader]')).toHaveClass('done');
  await expect(story.locator('[data-sg=chapter-label]')).toHaveText('Prologue');
  await expect(page.locator('#mobile-cinematic')).toBeFocused();
});

test('animated artwork failure selects the static preference without automatic retries', async ({ page }) => {
  await page.route('**/parallax/mobile-balanced/s1_01_sky.webp', route => route.abort());
  await page.goto('/');
  await page.locator('.mobile-cinematic').evaluate(element => element.scrollIntoView({ block: 'start' }));
  await expect(page.getByText('The animated intro could not load.', { exact: false })).toBeVisible();
  await expect(page.locator('.sg-parallax')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Retry animated intro' })).toBeVisible();
  await page.reload();
  await expect(page.locator('.mobile-opening img')).toBeVisible();
  await expect(page.locator('.sg-parallax')).toHaveCount(0);
  await page.unroute('**/parallax/mobile-balanced/s1_01_sky.webp');
  await page.getByRole('button', { name: 'Play animated intro' }).click();
  await page.locator('.mobile-cinematic').evaluate(element => element.scrollIntoView({ block: 'start' }));
  await expect(page.locator('[data-sg=loader]')).toHaveClass('done');
  await page.getByRole('button', { name: 'Use static view' }).click();
  await expect(page.locator('.sg-parallax')).toHaveCount(0);
});

test('interrupted mobile sessions recover to low-memory and static with an explicit retry', async ({ page }) => {
  const key = 'samurai-greg-cinematic-recovery-v1';
  await page.addInitScript(key => {
    const sample = new URLSearchParams(location.search).get('simulateInterruption');
    if (!sample) return;
    sessionStorage.setItem(key, JSON.stringify({
      version: 1, profile: sample === '1' ? 'balanced' : 'low',
      session: 'interrupted-document-fixture', chapter: 4, lastActiveAt: Date.now(),
      state: 'active', interruptions: Number(sample) - 1,
    }));
  }, key);
  const marker = () => page.evaluate(key => JSON.parse(sessionStorage.getItem(key)), key);

  await page.goto('/?simulateInterruption=1');
  await expect(page.locator('.sg-parallax')).toHaveAttribute('data-mobile-budget', 'low');
  await expect(page.locator('[data-sg=loader]')).toHaveClass('done');
  expect(await marker()).toMatchObject({ interruptions: 1 });

  await page.evaluate(() => history.replaceState(history.state, '', '/'));
  await page.reload();
  await expect(page.locator('[data-sg=loader]')).toHaveClass('done');
  expect(await marker()).toMatchObject({ profile: 'low', interruptions: 1 });

  await page.goto('/?simulateInterruption=2');
  await expect(page.locator('.sg-parallax')).toHaveCount(0);
  await expect(page.getByText(/may have been interrupted more than once/)).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Professional profiles' }).first()).toBeVisible();
  expect(await marker()).toMatchObject({ profile: 'static', interruptions: 2, state: 'exit' });
  await page.getByRole('button', { name: 'Retry animated intro' }).click();
  await page.locator('.sg-parallax').evaluate(stage => stage.scrollIntoView({ block: 'start' }));
  await expect(page.locator('[data-sg=loader]')).toHaveClass('done');
  await expect(page.locator('.sg-parallax')).toHaveAttribute('data-mobile-budget', 'low');
  expect(await marker()).toMatchObject({ profile: 'low', interruptions: 0 });
});
