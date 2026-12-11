import { env } from 'node:process';
import { expect } from '@playwright/test';

export const legacyIntroEnabled = env.VITE_ENABLE_LEGACY_GAME_INTRO === 'true';
export const gameEntryScene = legacyIntroEnabled ? 'TitleScene' : 'GameEntryScene';
export const replayPhase = legacyIntroEnabled ? 'game-phase-title' : 'game-phase-objective';

export const portfolioHero = page => page.locator('.portfolio-opening, .mobile-opening:has(.portfolio-title)');
export async function primaryDestination(page, name) {
  const nav = page.getByRole('navigation', { name: 'Primary', exact: true });
  await expect(nav).toBeVisible();
  const menu = nav.getByRole('button', { name: 'Menu', exact: true });
  if (await menu.isVisible() && await menu.getAttribute('aria-expanded') === 'false') await menu.click();
  return nav.getByRole('link', { name, exact: true });
}
export async function observeExperiences(page, { cinematic = true } = {}) {
  // Test-only interception: application builds expose no diagnostic globals.
  for (const [module, marker, replacement] of [
    ['components/GameContainer.jsx', 'gameInstanceRef.current = game;', 'gameInstanceRef.current = game; window.__testGame = game; window.__gameBoots = (window.__gameBoots || 0) + 1;'],
    ['parallax/ParallaxExperience.jsx', 'instance.current = engine;', 'instance.current = engine; window.__testIntro = engine;'],
  ]) {
    if (!cinematic && module.startsWith('parallax/')) continue;
    await page.route(`**/src/${module}*`, async route => {
      const response = await route.fetch();
      await route.fulfill({ response, body: (await response.text()).replace(marker, replacement) });
    });
  }
}
export async function mockGameApi(page, requests = []) {
  await page.route('**/api/**', route => {
    const request = route.request(); requests.push({ url: request.url(), method: request.method(), body: request.postDataJSON() });
    return route.fulfill({ json: request.method() === 'POST'
      ? { accepted: true, rank: 1, message: 'Local QA run recorded.', session_id: 'local-test-session', submission_token: 'local-test-token', score: { id: 42, player_name: 'QA Warrior', completion_time_ms: 10000, rank: 1 }, scores: [] }
      : { scores: [], data: [] } });
  });
}
export async function enterQuest(page) {
  await page.getByRole('navigation', { name: 'Primary', exact: true }).getByRole('button', { name: 'Play Game', exact: true }).click();
  await expect(page.locator('.objective-screen, .mobile-rotate-prompt')).toBeVisible({ timeout: 15000 });
}
export async function beginQuest(page) {
  await enterQuest(page);
  await page.getByRole('button', { name: 'BEGIN JOURNEY', exact: true }).click();
  await page.waitForFunction(() => window.__testGame?.scene.keys.Level1?.isGameActive);
  await page.locator('#quest-game').focus();
}
export async function exitFullscreenQuest(page) {
  const exit = page.getByRole('button', { name: 'Exit fullscreen', exact: true }).or(
    page.getByRole('button', { name: 'Close fullscreen and return to inline game', exact: true }),
  );
  if (await exit.isVisible()) {
    await exit.click();
    await expect(exit).toHaveCount(0);
    await expect(page.locator('#quest-game')).toBeFocused();
  }
}
export async function hidden(page, value) {
  await page.evaluate(value => {
    Object.defineProperty(document, 'hidden', { configurable: true, value });
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: value ? 'hidden' : 'visible' });
    document.dispatchEvent(new Event('visibilitychange'));
  }, value);
}
