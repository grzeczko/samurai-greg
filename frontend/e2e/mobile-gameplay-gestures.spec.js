import { expect, test } from '@playwright/test';
import { mockGameApi, observeExperiences } from './helpers/experience.js';

const nativeGestures = ['contextmenu', 'selectstart', 'dragstart'];

function gesturesAllowed(locator) {
  return locator.evaluate((element, types) => types.map((type) =>
    element.dispatchEvent(new Event(type, { bubbles: true, cancelable: true })),
  ), nativeGestures);
}

async function startMobileQuest(page) {
  await observeExperiences(page);
  await mockGameApi(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Play Game', exact: true }).first().tap();
  await expect(page.getByRole('heading', { name: /Rotate your device/ })).toBeVisible();
  await expect(page.locator('[data-mobile-gameplay]')).toHaveCount(0);
  await page.setViewportSize({ width: 844, height: 320 });
  await page.getByRole('button', { name: 'BEGIN JOURNEY', exact: true }).tap();
  await expect(page.getByRole('button', { name: 'Move right', exact: true })).toBeVisible();
  await page.waitForFunction(() => window.__testGame?.scene.keys.Level1?.isGameActive);
}

test.beforeEach(({ isMobile }) => test.skip(!isMobile, 'Mobile gameplay'));

test('mobile canvas and controls cancel native gestures while preserving touch input', async ({ page, browserName }) => {
  await startMobileQuest(page);
  const canvas = page.locator('#phaser-container canvas');
  const controls = page.getByLabel('Mobile game controls');
  const pause = controls.getByRole('button', { name: 'Pause quest' });
  const right = controls.getByRole('button', { name: 'Move right' });
  const buttons = controls.locator('.mobile-touch-controls__button');
  for (const surface of [canvas, ...await buttons.all(), pause, right.locator('svg')]) {
    expect(await gesturesAllowed(surface)).toEqual([false, false, false]);
    await expect(surface).toHaveCSS(browserName === 'webkit' ? '-webkit-user-select' : 'user-select', 'none');
    await expect(surface).toHaveCSS('touch-action', 'none');
    await expect(surface).toHaveCSS('-webkit-tap-highlight-color', 'rgba(0, 0, 0, 0)');
  }

  // Record real touchscreen taps through the same input state consumed by Phaser.
  await page.evaluate(async () => {
    const { gameControls } = await import('/src/game/input/controlsState.js');
    const setTouchAction = gameControls.setTouchAction.bind(gameControls);
    window.touchPresses = [];
    gameControls.setTouchAction = (action, pressed) => {
      if (pressed) window.touchPresses.push(action);
      setTouchAction(action, pressed);
    };
  });
  for (const button of await buttons.all()) {
    await button.tap();
    await button.tap();
  }
  expect(await page.evaluate(() => window.touchPresses)).toEqual(
    ['left', 'right', 'jump', 'attack', 'dash', 'throw', 'defend'].flatMap(action => [action, action]),
  );

  const jump = controls.getByRole('button', { name: 'Jump', exact: true });
  const attack = controls.getByRole('button', { name: 'Attack', exact: true });
  const state = () => page.evaluate(async () => {
    const { gameControls } = await import('/src/game/input/controlsState.js');
    return gameControls.getMergedState();
  });
  if (browserName === 'chromium') {
    const cdp = await page.context().newCDPSession(page);
    const points = await Promise.all([right, jump, attack].map(async (locator, id) => {
      const { x, y, width, height } = await locator.boundingBox();
      return { x: x + width / 2, y: y + height / 2, id };
    }));
    const [movePoint, ...actionPoints] = points;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [movePoint] });
    for (const actionPoint of actionPoints) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [movePoint, actionPoint] });
      expect(await state()).toMatchObject({ right: true, [actionPoint.id === 1 ? 'jump' : 'attack']: true });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [actionPoint] });
      expect(await state()).toMatchObject({ right: true, jump: false, attack: false });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else {
    // Playwright WebKit only exposes single-touch taps.
    const touch = (locator, type, pointerId) => locator.evaluate((element, event) => {
      element.dispatchEvent(new PointerEvent(event.type, {
        bubbles: true, cancelable: true, pointerType: 'touch', pointerId: event.pointerId,
      }));
    }, { type, pointerId });
    await touch(right, 'pointerdown', 1);
    for (const [locator, action] of [[jump, 'jump'], [attack, 'attack']]) {
      await touch(locator, 'pointerdown', 2);
      expect(await state()).toMatchObject({ right: true, [action]: true });
      await touch(locator, 'pointerup', 2);
      expect(await state()).toMatchObject({ right: true, [action]: false });
    }
    await touch(right, 'pointerup', 1);
  }
  expect(Object.values(await state()).some(Boolean)).toBe(false);

  const originalControls = await controls.elementHandle();
  await pause.tap();
  const resume = page.getByRole('button', { name: 'Resume', exact: true });
  await expect(resume).toBeVisible();
  expect(await gesturesAllowed(canvas)).toEqual([true, true, true]);
  expect(await gesturesAllowed(originalControls)).toEqual([true, true, true]);
  await page.getByRole('button', { name: 'Exit fullscreen', exact: true }).tap();
  await page.getByRole('button', { name: 'Fullscreen', exact: true }).tap();
  await resume.tap();
  await expect(right).toBeVisible();
  expect(await gesturesAllowed(canvas)).toEqual([false, false, false]);
  await expect(canvas).toHaveCount(1);
});

test('codex scrolling and score fields remain outside the mobile gesture guard', async ({ page }) => {
  await startMobileQuest(page);
  await page.evaluate(() => {
    const scene = window.__testGame.scene.keys.Level1;
    scene.onCollectibleCollected(scene.collectibles.find(item => item.powerup.id === 'music-battle-x'));
  });
  const reader = page.locator('.codex-folio__reader');
  await expect(reader).toBeVisible();
  expect(await gesturesAllowed(reader)).toEqual([true, true, true]);
  await expect(reader).toHaveCSS('touch-action', 'pan-y pinch-zoom');
  await reader.press('End');
  await expect.poll(() => reader.evaluate(element => element.scrollTop)).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Continue Journey', exact: true }).tap();
  await page.waitForFunction(() => window.__testGame.scene.keys.Level1.isGameActive);

  await page.evaluate(() => {
    const scene = window.__testGame.scene.keys.Level1;
    scene.onBossDefeated();
    scene.openPortal();
    scene.onPortalEntered();
  });
  await expect(page.getByRole('heading', { name: 'The Golden Résumé Reclaimed', exact: true })).toBeVisible();
  for (const label of ['Display name', 'Location']) {
    const field = page.getByLabel(label, { exact: true });
    await field.fill('Mobile QA');
    await expect(field).toHaveValue('Mobile QA');
    expect(await gesturesAllowed(field)).toEqual([true, true, true]);
  }
});
