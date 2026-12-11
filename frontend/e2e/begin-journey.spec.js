import { env } from 'node:process';
import { expect, test } from '@playwright/test';
import { exitFullscreenQuest, gameEntryScene, legacyIntroEnabled, mockGameApi, observeExperiences } from './helpers/experience.js';

const begin = page => page.getByRole('button', { name: 'BEGIN JOURNEY', exact: true });
const play = page => page.getByRole('navigation', { name: 'Primary', exact: true })
  .getByRole('button', { name: 'Play Game', exact: true });
const rotate = page => page.getByRole('heading', { name: /Rotate your device/ });
const press = (locator, isMobile) => isMobile ? locator.tap() : locator.click();

async function rotateForBriefing(page) {
  await expect(rotate(page)).toBeVisible({ timeout: 15000 });
  const { width, height } = page.viewportSize();
  await page.setViewportSize({ width: height, height: width });
}

async function openQuest(page, isMobile) {
  await page.goto('/');
  await press(play(page), isMobile);
  if (isMobile) await rotateForBriefing(page);
  await expect(begin(page)).toBeVisible({ timeout: 15000 });
}

async function observeStarts(page) {
  await page.evaluate(async () => {
    const { eventBridge } = await import('/src/game/events.js');
    const attempts = [];
    window.__journeyAttempts = attempts;
    document.addEventListener('click', event => {
      if (!event.isTrusted || !event.target.closest('.objective-screen__button')) return;
      const attempt = { clicked: performance.now(), feedback: null, ready: null, starts: 0 };
      attempts.push(attempt);
      const watchFrame = () => {
        const feedback = document.querySelector('.objective-screen__button:disabled, .mobile-rotate-prompt, .game-phase-playing');
        if (feedback && getComputedStyle(feedback).visibility === 'visible'
          && Number(getComputedStyle(feedback).opacity) > 0) {
          attempt.feedback = performance.now() - attempt.clicked;
        } else window.requestAnimationFrame(watchFrame);
      };
      window.requestAnimationFrame(watchFrame);
    }, true);
    eventBridge.on('game:started', () => {
      const attempt = attempts.at(-1);
      if (attempt) {
        attempt.ready = performance.now() - attempt.clicked;
        const focused = document.activeElement;
        attempt.focused = focused?.id === 'quest-game' || focused?.matches('.game-stage-shell__frame');
        attempt.starts++;
      }
    });
  });
}

async function setup(page) {
  const requests = [];
  await mockGameApi(page, requests);
  await observeExperiences(page, { cinematic: false });
  return requests;
}

async function expectRun(page, requests, testInfo, count = 1) {
  await page.waitForFunction(() => {
    const game = window.__testGame;
    return game?.scene.isActive('Level1') && game.scene.keys.Level1.isGameActive && game.loop.running;
  });
  await expect(page.locator('.game-phase-playing')).toBeVisible();
  await expect.poll(() => requests.filter(request => /\/session$/.test(request.url)).length).toBe(count);
  await expect.poll(() => page.evaluate(() => window.__journeyAttempts.at(-1)?.feedback)).not.toBeNull();
  const attempts = await page.evaluate(() => window.__journeyAttempts);
  expect(attempts).toHaveLength(count);
  for (const { feedback, focused, ready, starts } of attempts) {
    expect(starts).toBe(1);
    expect(focused).toBe(true);
    expect(feedback).toBeGreaterThanOrEqual(0);
    expect(ready).toBeGreaterThanOrEqual(0);
  }
  await testInfo.attach('begin-journey-timing', { body: JSON.stringify(attempts), contentType: 'application/json' });
  console.log(testInfo.project.name, testInfo.title, JSON.stringify(attempts.map(({ feedback, ready }) => ({ feedback, ready }))));
}

test('one Begin Journey press starts after slow shared artwork delivery', async ({ page, isMobile }, testInfo) => {
  const requests = await setup(page);
  let releaseAsset;
  const held = new Promise(resolve => { releaseAsset = resolve; });
  const sprite = /\/assets\/characters\/.*FULL_Samurai.*\/IDLE\.png/;
  await page.route(sprite, async route => {
    await held;
    await route.continue();
  });
  await page.goto('/');
  try {
    const requested = page.waitForRequest(sprite);
    await press(play(page), isMobile);
    await requested;
    await expect(begin(page)).toHaveCount(0);
  } finally {
    releaseAsset();
  }
  if (isMobile) await rotateForBriefing(page);
  await expect(begin(page)).toBeVisible({ timeout: 15000 });
  await observeStarts(page);
  await press(begin(page), isMobile);
  await expectRun(page, requests, testInfo);
});

test('one Begin Journey tap survives a return to portrait from the briefing', async ({ page, isMobile }, testInfo) => {
  test.skip(!isMobile, 'Mobile orientation');
  const requests = await setup(page);
  const portrait = page.viewportSize();
  await openQuest(page, true);
  await page.setViewportSize(portrait);
  await expect(page.locator('.game-shell--portrait')).toHaveCount(1);
  await observeStarts(page);
  await begin(page).tap();
  await expect(rotate(page)).toBeVisible();
  expect(requests.filter(request => /\/session$/.test(request.url))).toHaveLength(0);
  await page.setViewportSize({ width: portrait.height, height: portrait.width });
  await expectRun(page, requests, testInfo);
});

test('one Begin Journey press shows status while Level 1 is loading', async ({ page, isMobile }, testInfo) => {
  const requests = await setup(page);
  await openQuest(page, isMobile);
  await observeStarts(page);
  const asset = '**/begin-journey-test.txt';
  let releaseAsset;
  const held = new Promise(resolve => { releaseAsset = resolve; });
  await page.route(asset, async route => {
    await held;
    await route.fulfill({ body: 'Level asset', contentType: 'text/plain' });
  });
  await page.evaluate(() => {
    const level = window.__testGame.scene.keys.Level1;
    const preload = level.preload;
    level.preload = function () {
      preload.call(this);
      this.load.text('begin-journey-test', '/begin-journey-test.txt');
    };
  });
  try {
    const requested = page.waitForRequest(asset);
    await press(begin(page), isMobile);
    await requested;
    const starting = page.getByRole('button', { name: 'STARTING JOURNEY…', exact: true });
    await expect(starting).toBeVisible();
    await expect(starting).toBeDisabled();
    await expect.poll(() => page.evaluate(() => window.__journeyAttempts.at(-1)?.feedback)).not.toBeNull();
    expect(requests.filter(request => /\/session$/.test(request.url))).toHaveLength(0);
    await exitFullscreenQuest(page);
    await expect(starting).toBeDisabled();
  } finally {
    releaseAsset();
  }
  await expectRun(page, requests, testInfo);
});

test('one Begin Journey press starts from the cinematic finale', async ({ page, isMobile }, testInfo) => {
  test.setTimeout(75000);
  const requests = await setup(page);
  await page.goto('/');
  const intro = page.locator('.sg-parallax');
  await expect(intro.locator('[data-sg=loader].done')).toBeAttached({ timeout: 20000 });
  await press(intro.locator('[data-sg=rail] button').nth(6), isMobile);
  await press(intro.getByRole('button', { name: 'Draw Your Sword', exact: true }), isMobile);
  await press(intro.getByRole('button', { name: 'Begin the Quest', exact: true }), isMobile);
  if (isMobile) await rotateForBriefing(page);
  await expect(begin(page)).toBeVisible({ timeout: 15000 });
  await observeStarts(page);
  await press(begin(page), isMobile);
  await expectRun(page, requests, testInfo);
});

test('one Begin Journey press starts a fresh run after Play Again with warm assets', async ({ page, isMobile }, testInfo) => {
  const requests = await setup(page);
  await openQuest(page, isMobile);
  await observeStarts(page);
  await press(begin(page), isMobile);
  await expectRun(page, requests, testInfo);
  await page.evaluate(() => window.__testGame.scene.keys.Level1.completeQuest());
  await press(page.getByRole('button', { name: 'Play Again', exact: true }), isMobile);
  await page.waitForFunction(scene => window.__testGame.scene.isActive(scene), gameEntryScene);
  if (legacyIntroEnabled) {
    await page.locator('#quest-game').focus();
    await page.keyboard.press('Enter', { delay: 80 });
  }
  await press(begin(page), isMobile);
  await expectRun(page, requests, testInfo, 2);
  expect(await page.evaluate(() => window.__gameBoots)).toBe(1);
});

test('the keyboard starts the journey with one activation', async ({ page, isMobile }, testInfo) => {
  test.skip(isMobile, 'Desktop keyboard');
  const requests = await setup(page);
  await openQuest(page, false);
  await observeStarts(page);
  await begin(page).press('Space');
  await expectRun(page, requests, testInfo);
  await expect(page.locator('#quest-game')).toBeFocused();
});

test('one Begin Journey press starts the standalone game', async ({ page, isMobile }, testInfo) => {
  const standalone = env.BEGIN_JOURNEY_STANDALONE_URL;
  test.skip(isMobile || !standalone, 'Standalone desktop host built with VITE_PARALLAX_INTRO=false');
  const requests = await setup(page);
  await page.goto(standalone);
  if (legacyIntroEnabled) {
    await page.waitForFunction(() => window.__testGame?.scene.isActive('TitleScene'));
    await page.getByRole('button', { name: /Move focus to the Samurai Greg game area/ }).click();
  }
  await expect(begin(page)).toBeVisible();
  await observeStarts(page);
  await begin(page).click();
  await expectRun(page, requests, testInfo);
});
