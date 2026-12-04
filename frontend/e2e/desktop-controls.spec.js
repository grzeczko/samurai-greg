import { expect, test } from '@playwright/test';
import { beginQuest, enterQuest, exitFullscreenQuest, mockGameApi, observeExperiences } from './helpers/experience.js';

const controls = page => page.getByRole('button', { name: 'Controls', exact: true });
const dialog = page => page.getByRole('dialog', { name: 'Keyboard controls', exact: true });
const close = page => dialog(page).getByRole('button', { name: 'Close keyboard controls' });
const fullscreen = page => page.getByRole('button', { name: 'Exit Full Screen', exact: true });
const reminder = page => page.locator('.quest-controls-reminder');

test.beforeEach(async ({ page, isMobile }) => {
  test.skip(isMobile, 'Desktop keyboard controls');
  await observeExperiences(page);
});

test('briefing and inline instructions agree with the fullscreen controls dialog', async ({ page }) => {
  await mockGameApi(page);
  await page.setViewportSize({ width: 1024, height: 570 });
  await page.goto('/');
  await enterQuest(page);
  const briefing = page.locator('.objective-screen');
  const guide = briefing.getByRole('region', { name: 'Keyboard controls' });
  await expect(guide.getByText('Move left')).toBeVisible();
  await expect(guide.getByText('Defend')).toBeVisible();
  await expect(briefing.getByRole('button', { name: 'BEGIN JOURNEY' })).toBeInViewport({ ratio: 1 });

  await controls(page).press('Enter');
  await expect(dialog(page)).toBeVisible();
  await expect(dialog(page).getByRole('heading', { name: 'Movement' })).toBeVisible();
  await expect(dialog(page).getByRole('heading', { name: 'Combat' })).toBeVisible();
  await expect(dialog(page).getByRole('heading', { name: 'Interaction' })).toBeVisible();
  await expect(dialog(page).getByRole('heading', { name: 'Game management' })).toBeVisible();
  expect(await dialog(page).evaluate(element => {
    const nativeFullscreen = document.fullscreenElement || document.webkitFullscreenElement;
    return !nativeFullscreen || nativeFullscreen.contains(element);
  })).toBe(true);
  await expect(close(page)).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(dialog(page).locator('.quest-controls-dialog__reader')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(close(page)).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toHaveCount(0);
  await expect(controls(page)).toBeFocused();

  // Native fullscreen may exit on Escape before the page receives the key.
  await exitFullscreenQuest(page);
  await expect(page.getByRole('button', { name: 'Full Screen', exact: true })).toBeVisible();
  await expect(page.getByRole('complementary', { name: 'Control Codex' }).getByText('Move left')).toBeVisible();
  await controls(page).click();
  await expect(dialog(page)).toBeVisible();
  await close(page).click();
  await page.getByRole('button', { name: 'Full Screen', exact: true }).click();
  await expect(fullscreen(page)).toBeVisible();
  await expect(controls(page)).toBeVisible();
});

test('the dialog freezes gameplay while retaining the active clock, music, and previous pause state', async ({ page }) => {
  const requests = [];
  await mockGameApi(page, requests);
  await page.goto('/');
  await beginQuest(page);
  await expect(reminder(page)).toBeVisible();
  await expect(reminder(page)).toHaveCount(0, { timeout: 6500 });
  await page.waitForFunction(() => window.__testGame.scene.keys.Level1.gameMusic?.isPlaying);
  await page.evaluate(() => {
    const game = window.__testGame;
    window.controlsTestMusic = game.scene.keys.Level1.gameMusic;
    window.controlsTestContext = game.sound.context;
  });
  const snapshot = () => page.evaluate(() => {
    const game = window.__testGame;
    const scene = game.scene.keys.Level1;
    const { x, y } = scene.player.getSprite();
    return {
      x, y, lives: scene.lives, score: scene.score, throws: scene.player.getThrowsRemaining(),
      keyboard: game.input.keyboard.enabled, running: game.loop.running,
      sameMusic: scene.gameMusic === window.controlsTestMusic && scene.gameMusic.isPlaying,
      sameContext: game.sound.context === window.controlsTestContext,
      held: scene.player.pressedKeys.size,
    };
  });
  const elapsed = () => page.evaluate(() => window.__testGame.scene.keys.Level1.runTimer.getElapsedMs());
  await page.keyboard.down('d');
  await controls(page).click();
  const reading = await snapshot();
  expect(reading).toMatchObject({ running: false, keyboard: false, sameMusic: true, sameContext: true, held: 0 });
  const start = await elapsed();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('x');
  await page.keyboard.press('p');
  await expect.poll(elapsed).toBeGreaterThan(start + 100);
  expect(await snapshot()).toEqual(reading);
  await close(page).click();
  await expect(page.locator('#quest-game')).toBeFocused();
  await expect.poll(async () => (await snapshot()).keyboard).toBe(true);
  await page.locator('#quest-game').dispatchEvent('keydown', { key: 'd', code: 'KeyD', repeat: true });
  expect((await snapshot()).held).toBe(0);
  await page.keyboard.up('d');
  await page.keyboard.press('p');
  const pause = page.getByRole('dialog', { name: 'Hold the blade steady.' });
  const view = pause.getByRole('button', { name: 'View Controls' });
  await expect(view).toBeVisible();
  const pausedTime = await elapsed();
  await view.click();
  expect((await snapshot()).running).toBe(false);
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toHaveCount(0);
  await expect(view).toBeFocused();
  await expect(pause).toBeVisible();
  expect((await snapshot()).running).toBe(false);
  expect(await elapsed()).toBe(pausedTime);
  await pause.getByRole('button', { name: 'Resume', exact: true }).click();
  await expect.poll(async () => (await snapshot()).running).toBe(true);
  await exitFullscreenQuest(page);
  await controls(page).click();
  await expect(dialog(page)).toBeVisible();
  const inlineTime = await elapsed();
  expect((await snapshot()).running).toBe(false);
  await expect.poll(elapsed).toBeGreaterThan(inlineTime + 100);
  await close(page).click();
  await expect(page.locator('#quest-game')).toBeFocused();
  await expect.poll(async () => (await snapshot()).running).toBe(true);
  expect(await page.evaluate(() => window.__gameBoots)).toBe(1);
  expect(requests.filter(request => /\/session$/.test(request.url))).toHaveLength(1);
});
