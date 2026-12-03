import { expect, test } from '@playwright/test';
import { beginQuest, exitFullscreenQuest, mockGameApi, observeExperiences, primaryDestination } from './helpers/experience.js';

test('portfolio and chapter content fit compact and zoomed viewports', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Desktop cinematic captions');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await observeExperiences(page);
  await page.goto('/');
  await page.waitForFunction(() => window.__testIntro?.getState().ready);
  await expect(page.getByRole('main')).toHaveCount(1);
  await expect(page.getByRole('link', { name: 'Samurai Greg, return to the beginning' })).toBeVisible();
  await expect(page.locator('.portfolio-opening .portfolio-experience')).toContainText('Gregory Rzeczko');
  for (const [width, height] of [[320, 720], [360, 800], [768, 1024], [667, 375], [1280, 720]]) {
    await page.setViewportSize({ width, height });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.locator('.sg-parallax').evaluate(element => element.scrollIntoView({ block: 'start', behavior: 'instant' }));
    await page.evaluate(() => window.__testIntro.render(3.72, 0, 3000));
    await expect(page.getByRole('button', { name: 'Darkness Falls' })).toHaveAttribute('aria-current', 'step');
    await expect(page.getByRole('heading', { name: 'Darkness Falls' })).toBeVisible();
    const read = page.locator('.chapter.on').getByRole('button', { name: 'Read the Chapter' });
    await expect(read).toBeInViewport();
    await expect(page.getByRole('heading', { name: 'The Journey' })).toHaveCount(0);
    await read.click();
    const dialog = page.getByRole('dialog', { name: 'Darkness Falls' });
    const box = await dialog.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    expect(box.y + box.height).toBeLessThanOrEqual(height);
    await dialog.getByRole('button', { name: 'Close chapter' }).click();
    await page.evaluate(() => window.__testIntro.render(0, 0, 3000));
  }
});

test('finale keeps chapter shortcuts, focus, and replay available', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Desktop cinematic finale');
  await observeExperiences(page);
  await page.goto('/');
  await page.waitForFunction(() => window.__testIntro?.getState().ready);
  const shortcut = page.getByRole('button', { name: 'Enter the Game', exact: true });
  await shortcut.focus();
  await page.evaluate(() => window.__testIntro.render(6.4, 1, 5000));
  await expect(shortcut).toHaveAttribute('aria-current', 'step');
  await expect(shortcut).toBeFocused();
  await expect(page.getByRole('button', { name: 'Next chapter' })).toBeDisabled();
  await page.getByRole('link', { name: 'Samurai Greg, return to the beginning' }).click();
  await page.evaluate(() => window.__testIntro.resume());
  await expect(page.getByRole('navigation', { name: 'Story chapters' })).toBeVisible();
});

test('quest departure dialog isolates keyboard focus and Escape keeps the quest', async ({ page, isMobile }) => {
  if (isMobile) await page.setViewportSize({ width: 844, height: 390 });
  await observeExperiences(page);
  await mockGameApi(page);
  await page.goto('/');
  await beginQuest(page);
  await exitFullscreenQuest(page);
  await (await primaryDestination(page, 'Résumé')).click();
  const dialog = page.getByRole('alertdialog');
  await expect(dialog.getByRole('button', { name: 'Keep playing' })).toBeFocused();
  await page.locator('.portfolio-mark').evaluate(link => link.focus());
  await expect(dialog.getByRole('button', { name: 'Keep playing' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('#quest-game')).toBeFocused();
  await expect.poll(() => page.evaluate(() => window.__testGame.loop.running)).toBe(true);
});

test('recognition and résumé controls expose their visible names on compact screens', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/');
  const region = page.getByRole('region', { name: 'Featured In' });
  await expect(region.getByRole('heading', { name: 'Samurai Greg: The Interactive Résumé Built with Phaser 4 and Laravel' })).toBeVisible();
  const article = region.getByRole('link', { name: 'Read the Feature', exact: true });
  await expect(article).toHaveAttribute('href', 'https://www.phaser.io/news/2026/07/samurai-greg-phaser-resume-game');
  await expect(region.getByText('Phaser News', { exact: true })).toBeVisible();
  await expect(region.locator('time')).toHaveAttribute('datetime', '2026-07-17');
  await article.focus();
  await expect(article).toBeFocused();
  await expect(article).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await page.goto('/resume');
  const resume = page.getByRole('main');
  const downloads = resume.getByRole('group', { name: 'Résumé downloads and sharing' });
  await expect(resume.getByRole('link', { name: /Back to Resume Quest|Contact Me/ })).toHaveCount(0);
  await expect(downloads.getByRole('link', { name: 'Download PDF Résumé', exact: true })).toHaveAttribute('download', /\.pdf$/);
  await expect(downloads.getByRole('link', { name: 'Download DOCX Résumé', exact: true })).toHaveAttribute('download', /\.docx$/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});

test('press is reachable from primary routes and has accessible, responsive article content', async ({ page }) => {
  for (const [route, width, height] of [['/', 320, 720], ['/home', 768, 1024], ['/resume', 1440, 900], ['/contact', 390, 844]]) {
    await page.setViewportSize({ width, height });
    await page.goto(route);
    const press = await primaryDestination(page, 'Press & Recognition');
    await expect(press).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await press.click();
    const heading = page.getByRole('heading', { name: 'Press & Recognition', level: 1 });
    await expect(heading).toBeFocused();
    await expect(await primaryDestination(page, 'Press & Recognition')).toHaveAttribute('aria-current', 'page');
    if (width <= 700) await page.keyboard.press('Escape');
    const article = page.getByRole('article');
    await expect(article.getByRole('link', { name: 'Read Full Article on Phaser News' })).toHaveAttribute('href', 'https://www.phaser.io/news/2026/07/samurai-greg-phaser-resume-game');
    await expect(article.getByRole('img')).toBeVisible();
    await expect.poll(() => article.getByRole('img').evaluate(image => image.naturalWidth)).toBeGreaterThan(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  await page.goBack();
  await expect(page).toHaveURL(/\/contact$/);
  await page.goForward();
  await expect(page.getByRole('heading', { name: 'Press & Recognition', exact: true })).toBeVisible();
});

test('press navigation cleans up active and paused experiences after departure confirmation', async ({ page, isMobile }) => {
  if (isMobile) await page.setViewportSize({ width: 844, height: 390 });
  await observeExperiences(page);
  await mockGameApi(page);
  await page.goto('/');
  if (!isMobile) await page.waitForFunction(() => window.__testIntro?.getState().ready);
  const press = await primaryDestination(page, 'Press & Recognition');
  await press.click();
  await expect(page).toHaveURL(/\/press$/);
  if (!isMobile) await expect.poll(() => page.evaluate(() => window.__testIntro.getState().destroyed)).toBe(true);
  await page.goBack();
  await beginQuest(page);
  await page.evaluate(() => { window.__pressTestAudio = window.__testGame.sound.context; });
  await (await primaryDestination(page, 'Press & Recognition')).click();
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.__testGame.loop.running)).toBe(false);
  await dialog.getByRole('button', { name: 'Leave quest' }).click();
  await expect(page).toHaveURL(/\/press$/);
  await expect(page.locator('canvas')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => !window.__pressTestAudio || window.__pressTestAudio.state === 'closed')).toBe(true);
  expect(await page.evaluate(async () => (await import('/src/game/events.js')).eventBridge.listenerCount('ui:press-start'))).toBe(0);
});
