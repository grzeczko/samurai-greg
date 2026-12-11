import { test, expect } from '@playwright/test';
import { observeExperiences, mockGameApi, beginQuest, enterQuest, exitFullscreenQuest, hidden, portfolioHero, primaryDestination, gameEntryScene, legacyIntroEnabled, replayPhase } from './helpers/experience.js';

async function open(page) {
  await observeExperiences(page); await mockGameApi(page); await page.goto('/');
}

test('initial cinematic never loads Phaser, starts audio or creates a game canvas; Play Game is single-flight', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Desktop cinematic pre-activation');
  const scripts = []; page.on('request', request => { if (request.resourceType() === 'script') scripts.push(request.url()); });
  await page.addInitScript(() => {
    window.__audioContexts = [];
    if (window.AudioContext) window.AudioContext = new Proxy(window.AudioContext, { construct(target, args) {
      const context = Reflect.construct(target, args); window.__audioContexts.push(context); return context;
    } });
  });
  await open(page);
  await expect(page.locator('[data-sg=loader]')).toHaveClass('done');
  expect(scripts.some(url => /GameContainer|phaser[.]js|scenes\/Level1|game\/events/.test(url))).toBe(false);
  expect(await page.evaluate(() => window.__audioContexts.length)).toBe(0);
  await expect(page.locator('#phaser-container canvas')).toHaveCount(0);
  await page.getByRole('navigation', { name: 'Primary', exact: true }).getByRole('button', { name: 'Play Game' }).evaluate(button => { for (let i = 0; i < 8; i++) button.click(); });
  await expect(page.locator('.objective-screen, .mobile-rotate-prompt')).toBeVisible();
  expect(await page.evaluate(() => window.__gameBoots)).toBe(1);
  await expect(page.locator('#phaser-container canvas')).toHaveCount(1);
  expect(await page.evaluate(() => window.__testIntro.getState().running)).toBe(false);
  expect(await page.evaluate(() => window.__testGame.sound.getAll().some(sound => sound.isPlaying && sound.volume > 0))).toBe(false);
  await expect(page.getByRole('button', { name: 'Press Start', exact: true })).toHaveCount(0);
});

test('module and asset failures provide retry without duplicate canvases', async ({ page }) => {
  let failModule = true;
  await observeExperiences(page); await mockGameApi(page);
  await page.route('**/src/components/GameContainer.jsx*', async (route) => {
    if (failModule) { failModule = false; await route.abort(); }
    else await route.fallback();
  });
  await page.goto('/'); await page.locator('.portfolio-nav').getByRole('button', { name: /Play Game/ }).click();
  await expect(page.getByRole('heading', { name: 'The quest could not load' })).toBeVisible();
  await page.getByRole('button', { name: 'Retry game' }).click();
  // Some browsers cache a failed module load until reload. Recovery must always
  // remain explicit and available, even when a dynamic-import retry is cached.
  await page.waitForFunction(() => document.querySelector('.objective-screen, .mobile-rotate-prompt') || document.querySelector('.quest-loading[role=alert]'));
  if (await page.getByRole('button', { name: 'Reload page' }).isVisible()) {
    await page.getByRole('button', { name: 'Reload page' }).click();
    await enterQuest(page);
  } else await expect(page.locator('.objective-screen, .mobile-rotate-prompt')).toBeVisible();
  await expect(page.locator('#phaser-container canvas')).toHaveCount(1);
  await page.goto('/');
  let failAsset = true;
  await page.route('**/assets/**', route => {
    if (failAsset && route.request().url().includes('/characters/') && route.request().url().endsWith('/IDLE.png')) {
      return route.abort();
    }
    return route.continue();
  });
  await page.locator('.portfolio-nav').getByRole('button', { name: /Play Game/ }).click();
  await expect(page.getByRole('heading', { name: 'The quest could not load' })).toBeVisible();
  failAsset = false;
  await page.getByRole('button', { name: 'Retry game' }).click();
  await expect(page.locator('.objective-screen, .mobile-rotate-prompt')).toBeVisible();
  await expect(page.locator('#phaser-container canvas')).toHaveCount(1);
});

test('replay, offscreen and hidden-tab transitions freeze simulation, preserve progress and restore only the owner', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Desktop cinematic loop ownership');
  await open(page);
  await beginQuest(page);
  const originalGame = await page.evaluate(() => { window.__savedGame = window.__testGame; return window.__gameBoots; });
  await exitFullscreenQuest(page);
  await page.locator('.portfolio-mark').click();
  await expect(page.locator('.cinematic-home')).toHaveAttribute('data-experience', 'cinematic-replay');
  await expect.poll(() => page.evaluate(() => window.__testGame.loop.running)).toBe(false);
  const saved = await page.evaluate(() => {
    const scene = window.__testGame.scene.keys.Level1;
    return { x: scene.player.getSprite().x, frame: window.__testGame.loop.frame, time: scene.runTimer.getElapsedMs() };
  });
  await page.locator('.sg-parallax').focus(); await page.keyboard.press('ArrowDown', { delay: 100 });
  await hidden(page, true); await expect.poll(() => page.evaluate(() => window.__testIntro.getState().running)).toBe(false);
  await hidden(page, false); await expect.poll(() => page.evaluate(() => window.__testIntro.getState().running)).toBe(true);
  await page.waitForTimeout(250);
  expect(await page.evaluate(() => { const scene = window.__testGame.scene.keys.Level1; return { x: scene.player.getSprite().x, frame: window.__testGame.loop.frame, time: scene.runTimer.getElapsedMs() }; })).toEqual(saved);
  for (let i = 0; i < 3; i++) {
    await page.getByRole('navigation', { name: 'Primary', exact: true }).getByRole('button', { name: 'Play Game', exact: true }).click();
    await expect(page.locator('#quest-game')).toBeFocused();
    await expect.poll(() => page.evaluate(() => window.__testGame.loop.running)).toBe(true);
    await hidden(page, true); await expect.poll(() => page.evaluate(() => window.__testGame.loop.running)).toBe(false);
    await hidden(page, false); await expect.poll(() => page.evaluate(() => window.__testGame.loop.running)).toBe(true);
    await exitFullscreenQuest(page);
    await page.locator('.portfolio-mark').click();
    await expect.poll(() => page.evaluate(() => window.__testGame.loop.running)).toBe(false);
  }
  expect(await page.evaluate(() => window.__gameBoots)).toBe(originalGame);
  expect(await page.evaluate(() => window.__savedGame === window.__testGame)).toBe(true);
  await expect(page.locator('#phaser-container canvas')).toHaveCount(1);
});

test('game entry, Hall of Fame, gesture audio preferences and route-abandon confirmation remain functional', async ({ page, isMobile }) => {
  await page.addInitScript(() => localStorage.setItem('samurai-greg-audio-settings', JSON.stringify({ muted: true, musicEnabled: false, musicVolume: .2 })));
  await open(page); if (isMobile) await page.setViewportSize({ width: 844, height: 390 });
  await enterQuest(page);
  await exitFullscreenQuest(page);
  const title = page.getByRole('button', { name: 'View Title Screen', exact: true });
  if (legacyIntroEnabled) {
    await title.click();
    await expect(page.locator('.game-phase-title')).toHaveCount(1);
    await expect(page.locator('#quest-game')).toBeFocused();
  } else await expect(title).toHaveCount(0);
  await page.getByRole('button', { name: 'Hall of Fame', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Hall of Fame', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Close Hall of Fame', exact: true }).click();
  await page.locator('#quest-game').focus();
  await expect.poll(() => page.evaluate(() => window.__testGame.input.keyboard.enabled && window.__testGame.loop.running)).toBe(true);
  if (legacyIntroEnabled) await page.keyboard.press('Enter', { delay: 100 });
  await expect(page.locator('.objective-screen, .mobile-rotate-prompt')).toBeVisible();
  await page.getByRole('button', { name: 'BEGIN JOURNEY', exact: true }).click();
  await page.waitForFunction(() => window.__testGame.scene.keys.Level1?.isGameActive);
  if (!isMobile) await exitFullscreenQuest(page);
  await expect(await primaryDestination(page, 'Hall of Fame')).toHaveAttribute('target', '_blank');
  const menu = page.getByRole('button', { name: 'Menu', exact: true });
  if (await menu.isVisible()) await menu.click();
  await expect.poll(async () => { const box = await page.locator('.game-stage-shell__frame').boundingBox(); return box.y >= 0 && box.y + box.height <= await page.evaluate(() => innerHeight); }).toBe(true);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('samurai-greg-audio-settings')).muted)).toBe(true);
  await (await primaryDestination(page, 'Résumé')).click();
  await expect(page.getByRole('alertdialog', { name: 'Leave this quest?' })).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.__testGame.loop.running)).toBe(false);
  await page.getByRole('button', { name: 'Keep playing', exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.__testGame.loop.running)).toBe(true);
  await (await primaryDestination(page, 'Contact')).click();
  await page.getByRole('button', { name: 'Leave quest', exact: true }).click();
  await expect(page).toHaveURL(/\/contact$/);
  expect(await page.evaluate(() => window.__testGame.loop.running)).toBe(false);
  await expect(page.locator('.sg-parallax, #phaser-container canvas')).toHaveCount(0);
  await page.goBack(); await expect(portfolioHero(page)).toBeVisible();
  await expect(page.locator('#phaser-container canvas')).toHaveCount(0);
});

test('all 18 codexes, completion, mocked high-score submission and play-again preserve existing integration', async ({ page, isMobile }) => {
  test.setTimeout(90000);
  const requests = []; await observeExperiences(page); await mockGameApi(page, requests); await page.goto('/');
  if (isMobile) await page.setViewportSize({ width: 844, height: 390 });
  await beginQuest(page);
  await expect.poll(() => requests.filter(request => /\/session$/.test(request.url)).length).toBe(1);
  expect(await page.evaluate(() => window.__testGame.scene.keys.Level1.levelPowerups.length)).toBe(18);
  // Drive the existing collection/completion handlers; this is an integration
  // regression, not a claim of an automated full boss-fight playthrough.
  for (let i = 0; i < 18; i++) {
    await page.waitForFunction(() => window.__testGame.loop.running && window.__testGame.scene.keys.Level1.isGameActive);
    await page.evaluate(() => {
      const scene = window.__testGame.scene.keys.Level1;
      scene.onCollectibleCollected(scene.collectibles[0]);
    });
    await expect(page.locator('.codex-folio[open]')).toBeVisible();
    await expect(page.locator('.game-stage-progress')).toHaveText(`Skills collected: ${i + 1} / 18`);
    await page.getByRole('button', { name: 'Continue Journey', exact: true }).click();
    await expect(page.locator('.codex-folio[open]')).toHaveCount(0);
  }
  await page.evaluate(() => {
    const scene = window.__testGame.scene.keys.Level1;
    scene.onBossDefeated(); scene.openPortal(); scene.onPortalEntered();
  });
  await expect(page.getByRole('heading', { name: 'The Golden Résumé Reclaimed', exact: true })).toBeVisible();
  expect(await page.evaluate(() => window.__testGame.scene.keys.Level1.score)).toBe(2800);
  await page.getByLabel('Display name', { exact: true }).fill('QA Warrior');
  await page.getByLabel('Location', { exact: true }).fill('Local Test');
  await page.getByRole('button', { name: 'Record My Run', exact: true }).click();
  await expect(page.getByText('Local QA run recorded.', { exact: true })).toBeVisible();
  const submission = requests.find(request => /\/high-scores$/.test(request.url) && request.method === 'POST');
  const completionReport = requests.find(request => request.body?.event_type === 'quest_completed');
  expect(completionReport).toBeDefined();
  expect(requests.indexOf(completionReport)).toBeLessThan(requests.indexOf(submission));
  const hallOfFame = page.getByRole('navigation', { name: 'Victory actions' }).getByRole('link', { name: 'Hall of Fame', exact: true });
  await expect(hallOfFame).toHaveAttribute('target', '_blank');
  await expect(hallOfFame).toHaveAttribute('href', '/hall-of-fame#run-42');
  expect(submission.body).toMatchObject({ codexes_collected: 18, total_codexes: 18, player_name: 'QA Warrior', location: 'Local Test', session_id: 'local-test-session' });
  expect(submission.body).not.toHaveProperty('ip_address');
  await page.getByRole('button', { name: /Play Again/i }).click();
  await expect(page.locator('.' + replayPhase)).toHaveCount(1);
  await expect(page.locator('#quest-game')).toBeFocused();
  await page.waitForFunction(scene => window.__testGame.scene.isActive(scene), gameEntryScene);
  if (!legacyIntroEnabled) await expect(page.getByRole('button', { name: 'Begin Journey' })).toBeEnabled();
  expect(requests.filter(request => /\/session$/.test(request.url))).toHaveLength(1);
  await expect(page.locator('.game-stage-progress')).toHaveText('Skills collected: 0 / 18');
  expect(await page.evaluate(() => window.__gameBoots)).toBe(1);
});

test('diagnostic completion never opens a ranked session or submits a score', async ({ page, isMobile }) => {
  const requests = [];
  await observeExperiences(page);
  await mockGameApi(page, requests);
  await page.goto('/?questDiagnostics=1');
  if (isMobile) await page.setViewportSize({ width: 844, height: 390 });
  await beginQuest(page);
  await page.evaluate(async () => {
    const { eventBridge } = await import('/src/game/events.js');
    eventBridge.emit('quest:complete', { completion_time_ms: 60000, codexes_collected: 17, total_codexes: 18 });
  });
  await expect(page.getByRole('heading', { name: 'The Golden Résumé Reclaimed', exact: true })).toBeVisible();
  await expect(page.getByText('Diagnostic runs are unranked.')).toBeVisible();
  await expect(page.locator('.victory-stats')).toContainText('17 / 18');
  await expect(page.locator('.victory-stats')).toContainText('01:00.00');
  await expect(page.locator('.victory-stats')).not.toContainText('rank');
  await expect(page.getByRole('button', { name: 'Record My Run', exact: true })).toHaveCount(0);
  expect(requests.filter(request => /\/api\/high-scores/.test(request.url))).toEqual([]);
});

test('keyboard and mobile controls retain ownership, rotation and manual pause', async ({ page, isMobile }) => {
  await open(page);
  if (isMobile) {
    await page.locator('.portfolio-nav').getByRole('button', { name: /Play Game/ }).click();
    await expect(page.getByRole('heading', { name: /Rotate your device/ })).toBeVisible();
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(page.locator('.objective-screen, .mobile-rotate-prompt')).toBeVisible();
    await page.getByRole('button', { name: 'BEGIN JOURNEY', exact: true }).click();
    await page.waitForFunction(() => window.__testGame.scene.keys.Level1?.isGameActive);
  } else await beginQuest(page);
  const before = await page.evaluate(() => window.__testGame.scene.keys.Level1.player.getSprite().x);
  if (isMobile) {
    const right = page.getByRole('button', { name: 'Move right', exact: true });
    await right.dispatchEvent('pointerdown', { pointerType: 'touch', pointerId: 1 });
    await expect.poll(() => page.evaluate(() => window.__testGame.scene.keys.Level1.player.getSprite().x)).toBeGreaterThan(before);
    await right.dispatchEvent('pointerup', { pointerType: 'touch', pointerId: 1 });
    for (const name of ['Jump', 'Attack', 'Dash', 'Throw', 'Defend']) {
      const button = page.getByRole('button', { name, exact: true });
      const box = await button.boundingBox();
      expect(box.width).toBeGreaterThanOrEqual(44); expect(box.height).toBeGreaterThanOrEqual(44);
      await button.dispatchEvent('pointerdown', { pointerType: 'touch', pointerId: 1 });
      await expect.poll(() => page.evaluate(async name => (await import('/src/game/input/controlsState.js')).gameControls.getMergedState()[name.toLowerCase()], name)).toBe(true);
      await button.dispatchEvent('pointerup', { pointerType: 'touch', pointerId: 1 });
    }
    await page.getByRole('button', { name: 'Pause quest', exact: true }).click();
  } else {
    await page.keyboard.down('ArrowRight');
    await expect.poll(() => page.evaluate(() => window.__testGame.scene.keys.Level1.player.getSprite().x)).toBeGreaterThan(before);
    await page.keyboard.up('ArrowRight');
    await page.keyboard.press('p', { delay: 100 });
  }
  await expect(page.getByText('Quest Paused', { exact: true })).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.__testGame.loop.running)).toBe(false);
  await page.getByRole('button', { name: 'Restart from Checkpoint' }).click();
  await page.waitForFunction(() => window.__testGame.scene.keys.Level1.isGameActive);
  await page.evaluate(() => {
    const level = window.__testGame.scene.keys.Level1;
    level.lives = 1;
    level.isPlayerInvulnerable = false;
    level.damagePlayer('Final life lost');
  });
  await page.waitForFunction(() => {
    const level = window.__testGame.scene.keys.Level1;
    return level.isGameActive && level.lives === 3 && level.deathCount === 1;
  });
  await expect(page.getByRole('button', { name: 'Begin Journey' })).toHaveCount(0);
  if (isMobile) await page.getByRole('button', { name: 'Pause quest', exact: true }).click();
  else await page.keyboard.press('p', { delay: 100 });
  await page.getByRole('button', { name: /Return to the story|Back to portfolio/ }).click();
  await expect(page.locator(isMobile ? '.mobile-cinematic' : '.portfolio-opening')).toBeInViewport();
  await page.getByRole('navigation', { name: 'Primary', exact: true }).getByRole('button', { name: 'Play Game', exact: true }).click();
  await expect(page.getByText('Quest Paused', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Resume', exact: true }).click();
  await expect.poll(() => page.evaluate(() => {
    const box = document.querySelector('#quest-game').getBoundingClientRect();
    return { running: window.__testGame.loop.running, experience: document.querySelector('.cinematic-home').dataset.experience, top: box.top, bottom: box.bottom, height: innerHeight, fullscreen: !!document.fullscreenElement };
  })).toMatchObject({ running: true });
  await expect(page.locator('#quest-game')).toBeFocused();
  await expect.poll(() => page.evaluate(() => window.__testGame.input.keyboard.enabled)).toBe(true);
  if (!isMobile) {
    // The first move can leave the player beside a platform, with rightward
    // movement blocked by collision. Verify resumed input into open space.
    const resumedX = await page.evaluate(() => window.__testGame.scene.keys.Level1.player.getSprite().x);
    await page.keyboard.down('ArrowLeft');
    await expect.poll(() => page.evaluate(() => window.__testGame.scene.keys.Level1.player.getSprite().x)).toBeLessThan(resumedX);
    await page.keyboard.up('ArrowLeft');
  }
});

test('route cycles dispose game loops, canvases, audio and bridge listeners', async ({ page }) => {
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await open(page);
  for (let i = 0; i < 3; i++) {
    await enterQuest(page);
    if (i === 1) {
      if (await page.locator('.mobile-rotate-prompt').count()) await page.setViewportSize({ width: 844, height: 390 });
      await page.getByRole('button', { name: 'BEGIN JOURNEY', exact: true }).click();
      await page.waitForFunction(() => window.__testGame.scene.keys.Level1?.isGameActive);
    }
    await page.evaluate(() => { window.__lastContext = window.__testGame.sound.context; });
    await expect.poll(() => page.evaluate(async () => (await import('/src/game/events.js')).eventBridge.listenerCount('ui:press-start'))).toBe(legacyIntroEnabled || i === 1 ? 1 : 0);
    await hidden(page, true); await hidden(page, false);
    await exitFullscreenQuest(page);
    await (await primaryDestination(page, 'Résumé')).click();
    if (i === 1) await page.getByRole('button', { name: 'Leave quest', exact: true }).click();
    await expect(page).toHaveURL(/\/resume$/);
    await expect(page.locator('canvas')).toHaveCount(0);
    expect(await page.evaluate(() => window.__testGame.loop.running)).toBe(false);
    await expect.poll(() => page.evaluate(() => !window.__lastContext || window.__lastContext.state === 'closed')).toBe(true);
    expect(await page.evaluate(async () => (await import('/src/game/events.js')).eventBridge.listenerCount('ui:press-start'))).toBe(0);
    await page.goBack(); await expect(portfolioHero(page)).toBeVisible();
    await expect(page.locator('#phaser-container canvas')).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});

test('blocked audio exposes a deliberate retry without blocking gameplay', async ({ page, isMobile }) => {
  await open(page); if (isMobile) await page.setViewportSize({ width: 844, height: 390 });
  await enterQuest(page);
  await page.evaluate(async () => {
    const { audioManager } = await import('/src/game/audio/AudioManager.js');
    window.__restoreAudioUnlock = audioManager.unlockSceneAudio;
    audioManager.unlockSceneAudio = async () => false;
  });
  await page.getByRole('button', { name: 'BEGIN JOURNEY', exact: true }).click();
  await page.waitForFunction(() => window.__testGame.scene.keys.Level1?.isGameActive);
  await expect(page.getByRole('button', { name: 'Enable audio', exact: true })).toBeVisible();
  await page.evaluate(async () => {
    const { audioManager } = await import('/src/game/audio/AudioManager.js');
    audioManager.unlockSceneAudio = window.__restoreAudioUnlock;
  });
  await page.getByRole('button', { name: 'Enable audio', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Enable audio', exact: true })).toHaveCount(0);
  expect(await page.evaluate(() => window.__testGame.scene.keys.Level1.isGameActive)).toBe(true);
});
