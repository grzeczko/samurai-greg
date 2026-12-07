import { test, expect } from '@playwright/test';
import { GAME_HEADER_COPY, PROFESSIONAL_TITLE } from '../src/components/gameHeaderCopy.js';
import { resumeLinks } from '../src/data/resumeData.js';
import { exitFullscreenQuest, mockGameApi, observeExperiences, portfolioHero, primaryDestination } from './helpers/experience.js';

async function open(page) {
  await observeExperiences(page);
  await page.route('**/api/**', route => route.fulfill({ json: { data: [], high_scores: [] } }));
  await page.goto('/');
}

test('integrated professional content, links, downloads, sharing and route history', async ({ page }) => {
  await open(page);
  const hero = portfolioHero(page);
  await expect(hero).toBeVisible();
  for (const text of [GAME_HEADER_COPY.brandTitle, GAME_HEADER_COPY.questTitle, PROFESSIONAL_TITLE]) {
    await expect(hero.getByText(text, { exact: true })).toBeVisible();
  }
  await expect(hero.locator('.portfolio-experience')).toHaveText(`${GAME_HEADER_COPY.identity} · ${GAME_HEADER_COPY.badge}`);
  await expect(hero.getByRole('link', { name: 'View Résumé', exact: true })).toHaveAttribute('href', '/resume');
  for (const [name, href] of [['LinkedIn', resumeLinks.linkedIn], ['Stack Overflow', resumeLinks.stackOverflow], ['GitHub', resumeLinks.github]]) {
    await expect(hero.getByRole('navigation', { name: 'Professional profiles' }).getByRole('link', { name, exact: true })).toHaveAttribute('href', href);
  }
  for (const link of await hero.locator('a[download]').all()) {
    const response = await page.request.get(await link.getAttribute('href'));
    expect(response.ok()).toBe(true);
    expect((await response.body()).length).toBeGreaterThan(1000);
  }
  for (const [name, target] of [['Share on LinkedIn', 'linkedin.com/sharing/share-offsite/'], ['Share on X', 'twitter.com/intent/tweet'], ['Share on Facebook', 'facebook.com/sharer/sharer.php'], ['Share on Reddit', 'reddit.com/submit'], ['Share by email', 'mailto:']]) {
    await expect(page.getByRole('link', { name, exact: true })).toHaveAttribute('href', new RegExp(target));
  }
  await (await primaryDestination(page, 'Résumé')).click();
  await expect(page).toHaveURL(/\/resume$/);
  await page.goBack(); await expect(portfolioHero(page)).toBeVisible();
  await page.goForward(); await expect(page).toHaveURL(/\/resume$/);
  await page.goto('/'); await (await primaryDestination(page, 'Contact')).click();
  await expect(page).toHaveURL(/\/contact$/);
  await page.goto('/home'); await expect(page.getByRole('heading', { name: 'Gregory Rzeczko' })).toBeVisible();
});

test('first-paint Play Game works with delayed assets and does not start the game', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Desktop cinematic asset delay');
  await page.route('**/parallax/assets/**', async route => { await new Promise(resolve => setTimeout(resolve, 1500)); await route.continue().catch(() => {}); });
  await open(page);
  await page.getByRole('navigation', { name: 'Primary', exact: true }).getByRole('button', { name: 'Play Game' }).click();
  await expect.poll(() => page.evaluate(() => document.activeElement.id)).toMatch(/quest-(section|game)/);
  await expect(page.locator('#quest-section')).toBeInViewport();
  await expect(page.locator('.game-phase-playing')).toHaveCount(0);
  await expect(page.locator('.objective-screen')).toBeVisible();
  await exitFullscreenQuest(page);
  await page.getByRole('button', { name: 'Replay Intro' }).click();
  await expect(page.locator('[data-sg=chapter-label]')).toHaveText('Prologue');
  await expect(portfolioHero(page)).toBeVisible();
  await page.reload(); await expect(portfolioHero(page)).toBeInViewport();
});

test('integrated chapters, reverse, reduced motion, finale, game controls and Hall of Fame', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Desktop cinematic chapters');
  await open(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.locator('[data-sg=loader]')).toHaveClass('done');
  const rail = page.locator('[data-sg=rail] button');
  for (let i = 0; i < 6; i++) {
    await rail.nth(i).click();
    await expect(page.locator('.chapter').nth(i)).toHaveClass(/on/);
  }
  await rail.nth(2).click(); await expect(page.locator('.chapter').nth(2)).toHaveClass(/on/);
  await rail.nth(6).click();
  await page.getByRole('button', { name: 'Draw Your Sword', exact: true }).click();
  const finale = page.locator('[data-sg=finale]');
  await expect(finale.getByRole('heading', { name: 'Your Journey Begins', exact: true })).toBeVisible();
  await expect(finale.locator('.tag')).toHaveText('The codices await. The Golden Résumé must be reclaimed. Step into the world of Samurai Greg and discover the experience, knowledge, and creativity behind the warrior.');
  await finale.getByRole('button', { name: 'Begin the Quest', exact: true }).click();
  await expect(page.locator('#quest-game')).toBeFocused();
  await expect(page.locator('.objective-screen')).toBeVisible();
  await exitFullscreenQuest(page);
  await page.getByRole('button', { name: 'Hall of Fame', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Hall of Fame', exact: true })).toBeVisible();
  await page.getByRole('button', { name: /Close Hall of Fame/i }).click();
  {
    await page.getByRole('button', { name: /Begin Journey/i }).click();
    await expect(page.locator('.objective-screen')).toHaveCount(0);
    await page.waitForFunction(() => window.__testGame.scene.keys.Level1?.isGameActive);
    await page.locator('#quest-game').focus();
    if (!isMobile) {
      const before = await page.evaluate(() => window.__testGame.scene.keys.Level1.player.getSprite().x);
      await page.keyboard.down('ArrowRight');
      await expect.poll(() => page.evaluate(() => window.__testGame.scene.keys.Level1.player.getSprite().x)).toBeGreaterThan(before);
      await page.keyboard.up('ArrowRight');
      await page.keyboard.press('Space', { delay: 100 });
    }
    if (isMobile) await page.getByRole('button', { name: 'Pause quest', exact: true }).click();
    else await page.keyboard.press('Escape', { delay: 100 });
    await expect(page.getByText('Quest Paused', { exact: true })).toBeVisible();
  }
  await page.getByRole('button', { name: /Return to the story/ }).click();
  await expect(portfolioHero(page)).toBeVisible();
  await expect(page.locator('body')).not.toHaveClass(/game-mobile-viewport-lock/);
});

test('responsive navigation, focus order and no horizontal overflow', async ({ page, browserName }) => {
  await open(page);
  for (const viewport of [{width:1920,height:1080},{width:1440,height:900},{width:1280,height:720},{width:1000,height:768},{width:821,height:768},{width:768,height:1024},{width:390,height:844},{width:360,height:800},{width:320,height:650},{width:844,height:390}]) {
    await page.setViewportSize(viewport);
    await expect(portfolioHero(page)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    for (const link of await page.locator('.portfolio-nav').locator('a:visible, button:visible').all()) {
      const box = await link.boundingBox();
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
    }
  }
  const header = page.locator('.portfolio-nav');
  const share = header.getByRole('button', { name: 'Share Résumé' });
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab';
  await page.locator('.portfolio-mark').focus();
  await page.keyboard.press(tab); await expect(header.getByRole('link', { name: 'Résumé', exact: true })).toBeFocused();
  await page.keyboard.press(tab); await expect(header.getByRole('link', { name: 'Press & Recognition', exact: true })).toBeFocused();
  await page.keyboard.press(tab); await expect(header.getByRole('link', { name: 'Hall of Fame', exact: true })).toBeFocused();
  await page.keyboard.press(tab); await expect(header.getByRole('link', { name: 'Contact', exact: true })).toBeFocused();
  await page.keyboard.press(tab); await expect(share).toBeFocused();
  await page.keyboard.press(tab); await expect(header.getByRole('button', { name: 'Play Game', exact: true })).toBeFocused();
  await page.setViewportSize({ width: 390, height: 844 });
  const menu = page.getByRole('button', { name: 'Menu', exact: true });
  await page.locator('.portfolio-mark').focus();
  await page.keyboard.press(tab);
  await expect(menu).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(menu).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press(tab);
  await expect(header.getByRole('link', { name: 'Résumé', exact: true })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveAttribute('aria-expanded', 'false');
  await expect(menu).toBeFocused();
  await page.keyboard.press(tab);
  await expect(share).toBeFocused();
  await page.keyboard.press(tab);
  await expect(header.getByRole('button', { name: 'Play Game', exact: true })).toBeFocused();
});

test('Play Game opens the quest from the professional pages', async ({ page }) => {
  await mockGameApi(page);
  await page.goto('/resume');
  await page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'Play Game' }).click();
  await expect(page).toHaveURL(url => url.pathname === '/');
  await expect(page.locator('.objective-screen, .mobile-rotate-prompt')).toBeVisible({ timeout: 15_000 });
});
