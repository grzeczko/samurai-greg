import { env } from 'node:process';
import { interceptAnalytics, restoreAnalyticsPreference } from './helpers/analytics.js';
import { expect, test } from '@playwright/test';
import { mockGameApi, observeExperiences, gameEntryScene, legacyIntroEnabled } from './helpers/experience.js';

const toggle = page => page.getByRole('button', { name: 'Full Screen', exact: true });
const exitToggle = page => page.getByRole('button', { name: 'Exit Full Screen', exact: true });
const close = page => page.getByRole('button', { name: 'Close fullscreen and return to inline game' });
const play = page => page.getByRole('navigation', { name: 'Primary', exact: true }).getByText('Play Game', { exact: true });
const stage = page => page.locator('.game-stage-shell__frame');
const canvas = page => page.locator('#phaser-container canvas');

test.beforeEach(async ({ page, isMobile }) => {
  test.skip(isMobile, 'Desktop fullscreen only');
  await mockGameApi(page);
});

for (const [path, entry] of [
  ['/', play],
  ['/#quest-section', page => page.locator('.epilogue-invitation').getByRole('button', { name: 'Play Game' })],
  ['/resume', play], ['/press', play], ['/contact', play], ['/hall-of-fame', play],
  ['/home', page => page.getByRole('link', { name: 'Play Resume Game' })],
  ['/hall-of-fame', page => page.getByRole('link', { name: 'Begin your quest' })],
]) {
  test(`enters fullscreen from ${path} (${entry === play ? 'navigation' : 'invitation'})`, async ({ page }) => {
    await page.addInitScript(() => {
      Element.prototype.requestFullscreen = function () {
        window.fullscreenRequests ??= [];
        window.fullscreenRequests.push(navigator.userActivation?.isActive ?? true);
        return Promise.reject(new DOMException('Fullscreen denied', 'NotAllowedError'));
      };
    });
    await page.goto(path);
    await entry(page).click();
    await expect(page.locator('.objective-screen')).toBeVisible();
    expect(await page.evaluate(() => window.fullscreenRequests)).toEqual([true]);
    await expect(exitToggle(page)).toBeVisible();
    await close(page).click();
    await expect(toggle(page)).toBeVisible();
    await expect(page.locator('.objective-screen')).toBeVisible();
  });
}

test('cinematic finale requests fullscreen from its Begin the Quest click', async ({ page }) => {
  await page.addInitScript(() => {
    Element.prototype.requestFullscreen = function () {
      window.finalOpeningActivation = navigator.userActivation?.isActive ?? true;
      return Promise.reject(new DOMException('Fullscreen denied', 'NotAllowedError'));
    };
  });
  await page.goto('/');
  await expect(page.locator('[data-sg=loader]')).toHaveClass('done');
  await page.locator('[data-sg=rail] button').nth(6).click();
  await page.getByRole('button', { name: 'Draw Your Sword', exact: true }).click();
  await page.getByRole('button', { name: 'Begin the Quest', exact: true }).click();
  await expect(page.locator('.objective-screen')).toBeVisible();
  await expect(exitToggle(page)).toBeVisible();
  expect(await page.evaluate(() => window.finalOpeningActivation)).toBe(true);
});

test('native fullscreen and browser exit synchronize the existing game', async ({ page }) => {
  await page.goto('/');
  await play(page).click();
  await expect(page.locator('.objective-screen')).toBeVisible();
  const native = () => page.evaluate(() => Boolean(document.fullscreenElement || document.webkitFullscreenElement));
  await expect.poll(native).toBe(true);
  const originalCanvas = await canvas(page).elementHandle();
  await page.evaluate(() => (document.exitFullscreen || document.webkitExitFullscreen).call(document));
  await expect(toggle(page)).toBeVisible();
  await toggle(page).click();
  await expect.poll(native).toBe(true);
  await close(page).click();
  await expect.poll(native).toBe(false);
  await expect(toggle(page)).toBeVisible();
  await toggle(page).click();
  await expect.poll(native).toBe(true);
  await page.keyboard.press('Escape');
  await expect.poll(native).toBe(false);
  await expect(toggle(page)).toBeVisible();
  expect(await originalCanvas.evaluate(node => node === document.querySelector('#phaser-container canvas'))).toBe(true);
});

test('viewport fallback fits the canvas below the controls and preserves the playing run and audio', async ({ page }) => {
  await page.addInitScript(() => {
    Element.prototype.requestFullscreen = undefined;
    Element.prototype.webkitRequestFullscreen = undefined;
  });
  await observeExperiences(page);
  await page.goto('/');
  await play(page).click();
  await page.getByRole('button', { name: 'BEGIN JOURNEY', exact: true }).click();
  await page.waitForFunction(() => {
    const game = window.__testGame;
    return game?.scene.keys.Level1?.gameMusic?.isPlaying;
  });
  const readRun = () => page.evaluate(() => {
    const game = window.__testGame;
    const level = game.scene.keys.Level1;
    return { boots: window.__gameBoots, x: level.player.getSprite().x, lives: level.lives };
  });
  await page.keyboard.down('ArrowRight');
  const initialX = (await readRun()).x;
  await expect.poll(async () => (await readRun()).x).toBeGreaterThan(initialX + 10);
  await page.keyboard.up('ArrowRight');
  await page.evaluate(() => {
    const game = window.__testGame;
    window.runBeforeToggle = game.scene.keys.Level1;
    window.musicBeforeToggle = window.runBeforeToggle.gameMusic;
    window.audioInterruptions = 0;
    for (const event of ['pause', 'stop', 'destroy']) {
      window.musicBeforeToggle.on(event, () => window.audioInterruptions++);
    }
  });
  const before = await readRun();
  for (const viewport of [{ width: 1010, height: 760 }, { width: 1300, height: 570 }]) {
    await page.setViewportSize(viewport);
    await expect.poll(async () => {
      const game = await canvas(page).boundingBox();
      const controls = await close(page).boundingBox();
      const frame = await stage(page).boundingBox();
      return game.y >= controls.y + controls.height - 1 &&
        Math.abs(game.width / game.height - 1024 / 600) < 0.01 &&
        Math.abs(frame.y + frame.height - viewport.height) < 2 &&
        Math.abs(game.y + game.height / 2 - frame.y - frame.height / 2) < 2 &&
        controls.x + controls.width <= viewport.width;
    }).toBe(true);
    await page.keyboard.press('Escape');
    await expect(toggle(page)).toBeVisible();
    await expect(page.getByText('Quest Paused', { exact: true })).toHaveCount(0);
    await toggle(page).click();
    await expect(exitToggle(page)).toBeVisible();
  }
  await exitToggle(page).click();
  await expect(toggle(page)).toBeVisible();
  expect(await page.evaluate(() => ({
    sameRun: window.runBeforeToggle === window.__testGame.scene.keys.Level1,
    sameMusic: window.musicBeforeToggle.isPlaying && window.__testGame.sound.getAll().includes(window.musicBeforeToggle),
    interruptions: window.audioInterruptions,
  }))).toEqual({ sameRun: true, sameMusic: true, interruptions: 0 });
  const after = await readRun();
  expect(after).toMatchObject({ boots: 1, lives: before.lives });
  expect(Math.abs(after.x - before.x)).toBeLessThan(20);
});

test('boss progress, victory and the ranked submission survive fullscreen changes and Play Again', async ({ page }) => {
  test.setTimeout(90000);
  const requests = [];
  await mockGameApi(page, requests);
  const tracking = env.VITE_GA_MOCK === 'true' ? await interceptAnalytics(page) : null;
  let rejectSubmission = Boolean(tracking);
  if (tracking) {
    await page.route('**/api/high-scores', route => {
      if (route.request().method() !== 'POST' || !rejectSubmission) return route.fallback();
      rejectSubmission = false;
      return route.fulfill({ status: 422, json: { success: false, message: 'Fixture validation failure.' } });
    });
  }
  await observeExperiences(page);
  if (tracking) await restoreAnalyticsPreference(page, 'accepted');
  await page.goto('/');
  await play(page).click();
  await page.getByRole('button', { name: 'BEGIN JOURNEY', exact: true }).click();
  const ready = () => page.waitForFunction(() => window.__testGame?.scene.keys.Level1?.isGameActive);
  const read = () => page.evaluate(() => {
    const { boss, lives, score, codexesCollected, isBossEncounterStarted } = window.__testGame.scene.keys.Level1;
    return { hp: boss.hp, lives, score, codexesCollected, isBossEncounterStarted };
  });
  await ready();
  for (let collected = 1; collected <= 18; collected++) {
    await page.evaluate(() => {
      const scene = window.__testGame.scene.keys.Level1;
      const { x, y } = scene.collectibles[0].getSprite();
      scene.player.getSprite().body.reset(x, y);
    });
    const next = page.getByRole('button', { name: 'Continue Journey' });
    await expect(next).toBeVisible();
    if (collected === 1) {
      const codexControls = page.locator('.codex-folio').getByRole('button', { name: 'Controls', exact: true });
      await codexControls.press('Enter');
      const guide = page.getByRole('dialog', { name: 'Keyboard controls' });
      await expect(guide).toBeVisible();
      await guide.getByRole('button', { name: 'Close keyboard controls' }).click();
      await expect(codexControls).toBeFocused();
      await expect(next).toBeVisible();
      expect(await page.evaluate(() => window.__testGame.scene.keys.Level1.codexesCollected)).toBe(1);
    }
    await page.evaluate(() => {
      const { player, currentCheckpoint: { x, y } } = window.__testGame.scene.keys.Level1;
      player.getSprite().body.reset(x, y);
    });
    await next.click();
    await ready();
  }
  await page.evaluate(() => {
    const scene = window.__testGame.scene.keys.Level1;
    scene.player.getSprite().body.reset(scene.bossTrigger.x, scene.boss.spawnY);
    scene.isPlayerInvulnerable = true;
  });
  await page.waitForFunction(() => {
    const scene = window.__testGame.scene.keys.Level1;
    return scene.isBossEncounterStarted && !scene.isBossIntroPlaying;
  });
  await page.evaluate(() => {
    const scene = window.__testGame.scene.keys.Level1;
    scene.isPlayerInvulnerable = true;
    scene.damageBoss(scene.player.getSprite().x, 55, 'QA hit');
  });
  const combat = await read();
  expect(combat).toMatchObject({ hp: 11, codexesCollected: 18, isBossEncounterStarted: true });
  await page.getByRole('button', { name: 'Controls', exact: true }).click();
  const guide = page.getByRole('dialog', { name: 'Keyboard controls' });
  await expect(guide).toBeVisible();
  const elapsedAtOpen = await page.evaluate(() => window.__testGame.scene.keys.Level1.runTimer.getElapsedMs());
  await expect.poll(() => page.evaluate(() => window.__testGame.scene.keys.Level1.runTimer.getElapsedMs()))
    .toBeGreaterThan(elapsedAtOpen + 100);
  expect(await read()).toEqual(combat);
  await guide.getByRole('button', { name: 'Close keyboard controls' }).click();
  await close(page).click();
  await expect(toggle(page)).toBeVisible();
  await toggle(page).click();
  await expect(exitToggle(page)).toBeVisible();
  expect(await read()).toEqual(combat);

  await page.waitForFunction(() => {
    const scene = window.__testGame.scene.keys.Level1;
    return scene.time.now >= scene.boss.nextDamageAt;
  });
  await page.evaluate(() => {
    const scene = window.__testGame.scene.keys.Level1;
    scene.boss.hp = 1;
    scene.damageBoss(scene.player.getSprite().x, 55, 'QA final hit');
  });
  await page.waitForFunction(() => window.__testGame.scene.keys.Level1.isPortalOpen);
  await page.evaluate(() => {
    const { player, portal } = window.__testGame.scene.keys.Level1;
    player.getSprite().body.reset(portal.x, portal.y);
  });
  await expect(page.getByRole('heading', { name: 'The Golden Résumé Reclaimed' })).toBeVisible();
  const victory = page.getByRole('region', { name: 'The Golden Résumé Reclaimed' });
  const stats = victory.locator('.victory-stats');
  expect(await victory.evaluate(screen => screen.scrollTop)).toBe(0);
  await expect(victory.locator('.victory-form')).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('button', { name: 'Controls', exact: true })).toHaveCount(0);
  await expect(page.locator('.game-hud-strip')).toHaveCount(0);
  await expect(stats).toContainText('18 / 18');
  const officialTime = await page.evaluate(() => {
    const scene = window.__testGame.scene.keys.Level1;
    return scene.runTimer.formatElapsedTime(scene.completionTimeMs);
  });
  await expect(stats).toContainText(officialTime);
  await expect(stats).toContainText('Provisional rank');
  await expect(victory.getByRole('img', { name: 'The recovered Golden Résumé scroll' })).toBeVisible();
  expect(await victory.locator('.victory-art img').evaluate(img => img.decode().then(() => img.naturalWidth))).toBeGreaterThan(0);
  const codices = victory.getByRole('region', { name: 'The Recovered Codices' });
  await expect(codices.locator('.victory-folio')).toHaveCount(5);
  await expect(codices.locator('.victory-entry')).toHaveCount(18);
  await codices.locator('summary').filter({ hasText: 'Music Battle X / The Music Hutch' }).press('Enter');
  const music = codices.getByRole('link', { name: 'Visit MusicBattleX', exact: true });
  await expect(music).toBeVisible();
  await expect(music).toHaveAttribute('href', 'https://musicbattlex.com/');
  await expect(music).toHaveAttribute('target', '_blank');
  const actions = victory.getByRole('navigation', { name: 'Victory actions' });
  await expect(actions.getByRole('link', { name: 'View Professional Résumé' })).toHaveAttribute('href', '/resume');
  await expect(actions.getByRole('link', { name: 'Download PDF' })).toHaveAttribute('download', 'Gregory_Rzeczko_Resume_2026.pdf');
  await expect(actions.getByRole('link', { name: 'Download DOCX' })).toHaveAttribute('download', 'Gregory_Rzeczko_Resume_2026.docx');
  const name = page.getByLabel('Display name');
  await name.fill('Fullscreen QA');
  await close(page).click();
  await expect(name).toHaveValue('Fullscreen QA');
  await toggle(page).click();
  await page.getByLabel('Location', { exact: true }).fill('Private test');
  await page.getByRole('button', { name: 'Record My Run' }).click();
  if (tracking) {
    await expect(page.getByText('Fixture validation failure.')).toBeVisible();
    expect(tracking.events('leaderboard_submit')).toHaveLength(0);
    await page.getByRole('button', { name: 'Record My Run' }).click();
  }
  await expect(page.getByText('Local QA run recorded.')).toBeVisible();
  if (tracking) {
    await expect.poll(() => tracking.events('leaderboard_submit').length).toBe(1);
    expect(tracking.events('codex_collected')).toHaveLength(18);
    expect(tracking.events('codex_read').filter(event => event.source_surface === 'collection')).toHaveLength(18);
    expect(tracking.events('codex_read').filter(event => event.source_surface === 'victory_codex')).toHaveLength(1);
    expect(tracking.events('boss_encounter')).toHaveLength(1);
    expect(tracking.events('boss_defeated')).toHaveLength(1);
    expect(tracking.events('game_complete')).toHaveLength(1);
    const time = await page.evaluate(() => window.__testGame.scene.keys.Level1.completionTimeMs);
    expect(tracking.events('game_complete')[0]).toMatchObject({ completion_time_ms: time, ranked_eligible: true });
    expect(tracking.events('leaderboard_submit')[0]).toMatchObject({ rank: 1, completion_time_ms: time });
    expect(tracking.events('page_view')).toHaveLength(1);
    expect(JSON.stringify(tracking.payloads)).not.toMatch(/local-test-session|local-test-token|Fullscreen QA|Private test/);
  }
  await expect(stats).toContainText('Hall of Fame rank');
  await expect(actions.getByRole('link', { name: 'Hall of Fame', exact: true })).toHaveAttribute('href', '/hall-of-fame#run-42');
  const path = request => new URL(request.url).pathname;
  expect(requests.filter(request => request.method === 'POST' && path(request).endsWith('/session'))).toHaveLength(1);
  expect(requests.find(request => request.method === 'POST' && path(request).endsWith('/high-scores'))?.body)
    .toMatchObject({ session_id: 'local-test-session', player_name: 'Fullscreen QA', codexes_collected: 18 });
  await page.getByRole('button', { name: 'Play Again', exact: true }).click();
  if (tracking) {
    await expect.poll(() => tracking.events('game_replay').length).toBe(1);
    expect(tracking.events('game_enter')).toHaveLength(1);
    expect(tracking.events('game_start')).toHaveLength(1);
  }
  await expect(page.getByRole('heading', { name: 'The Golden Résumé Reclaimed' })).toHaveCount(0);
  await page.waitForFunction(scene => window.__testGame.scene.isActive(scene), gameEntryScene);
  await expect(exitToggle(page)).toBeVisible();
  await page.getByRole('button', { name: 'Controls', exact: true }).click();
  await expect(guide).toBeVisible();
  await guide.getByRole('button', { name: 'Close keyboard controls' }).click();
  expect(await page.evaluate(scene => window.__testGame.scene.isActive(scene), gameEntryScene)).toBe(true);
  await close(page).click();
  await expect(toggle(page)).toBeVisible();
  await expect(page.locator('.game-hud-strip')).toBeVisible();
  if (legacyIntroEnabled) await page.keyboard.press('Enter');
  else await toggle(page).click();
  await expect(page.locator('.objective-screen')).toBeVisible();
  await expect(exitToggle(page)).toBeVisible();
  await page.getByRole('button', { name: 'BEGIN JOURNEY', exact: true }).click();
  await ready();
  if (tracking) {
    await expect.poll(() => tracking.events('game_start').length).toBe(2);
    expect(tracking.events('game_enter')).toHaveLength(1);
  }
  await expect(page.locator('.quest-controls-reminder')).toHaveCount(0);
  expect(await page.evaluate(() => window.__gameBoots)).toBe(1);
});
