import { expect, test, devices } from '@playwright/test';
import { exitFullscreenQuest, hidden, mockGameApi, observeExperiences, legacyIntroEnabled } from './helpers/experience.js';

const play = page => page.getByRole('navigation', { name: 'Primary' }).getByRole('button', { name: 'Play Game', exact: true });
const live = page => page.waitForFunction(() => {
  const game = window.__testGame;
  return game?.loop.running && game.scene.keys.Level1?.isGameActive;
});
const checkpoint = page => page.evaluate(() => {
  const game = window.__testGame;
  const scene = game.scene.keys.Level1;
  const textures = Object.values(game.textures.list).flatMap(texture => texture.source);
  return {
    renderer: game.renderer.gl ? 'WebGL' : 'Canvas',
    framebuffer: [game.canvas.width, game.canvas.height],
    textures: textures.length,
    rgbaBytes: Math.round(textures.reduce((bytes, source) => bytes + 4 * source.width * source.height, 0)),
    glTextures: game.renderer.glTextureWrappers?.length,
    glFramebuffers: game.renderer.glFramebufferWrappers?.length,
    objects: scene.children.length,
    bodies: scene.physics.world.bodies.size + scene.physics.world.staticBodies.size,
    introCanvases: document.querySelectorAll('.sg-parallax canvas').length,
    introImages: document.querySelectorAll('.sg-parallax img[src]').length,
    bossTimers: scene.boss.timers.size,
    sounds: game.sound.getAll().length,
  };
});

async function fight(page, mobile, { retry = false } = {}) {
  await live(page);
  const startingPosition = await page.evaluate(() => {
    const { x, y } = window.__testGame.scene.keys.Level1.currentCheckpoint;
    return { x, y };
  });
  for (let collected = 1; collected <= 18; collected++) {
    await live(page);
    await page.evaluate(() => {
      const scene = window.__testGame.scene.keys.Level1;
      const { x, y } = scene.collectibles[0].getSprite();
      scene.player.getSprite().body.reset(x, y);
    });
    const continueButton = page.getByRole('button', { name: 'Continue Journey' });
    await expect(continueButton).toBeVisible();
    await expect(page.locator('.game-stage-progress')).toHaveText(`Skills collected: ${collected} / 18`);
    await page.evaluate(({ x, y }) => {
      const player = window.__testGame.scene.keys.Level1.player.getSprite();
      player.body.reset(x, y);
    }, startingPosition);
    await continueButton.click();
  }
  await live(page);
  await page.evaluate(() => {
    const scene = window.__testGame.scene.keys.Level1;
    scene.player.getSprite().body.reset(scene.bossTrigger.x - 120, scene.boss.spawnY);
  });
  await page.waitForFunction(() => window.questDiagnostics.read().current.some(event => event.checkpoint === 'boss-approach'));
  const before = await checkpoint(page);
  await page.evaluate(() => {
    const scene = window.__testGame.scene.keys.Level1;
    scene.player.getSprite().body.reset(scene.bossTrigger.x, scene.boss.spawnY);
  });
  await page.waitForFunction(() => window.__testGame.scene.keys.Level1.isBossIntroPlaying);
  await live(page);
  // Let the boss act on its own first. Verify time and simulation both continue.
  await page.waitForFunction(() => {
    const { boss } = window.__testGame.scene.keys.Level1;
    return ['slash', 'dash', 'jumpSlam'].includes(boss.state);
  });
  await hidden(page, true);
  await expect.poll(() => page.evaluate(() => window.__testGame.loop.running)).toBe(false);
  await hidden(page, false);
  await live(page);
  const combat = await checkpoint(page);
  if (mobile) {
    const landscape = page.viewportSize();
    await page.setViewportSize({ width: landscape.height, height: landscape.width });
    await page.setViewportSize(landscape);
    await live(page);
  }
  const attackCycle = await page.evaluate(() => {
    const scene = window.__testGame.scene.keys.Level1;
    scene.isPlayerInvulnerable = true;
    return scene.time.now;
  });
  await page.waitForFunction(start => window.__testGame.scene.keys.Level1.time.now - start >= 5500, attackCycle);
  const sustained = await checkpoint(page);
  expect(sustained.bossTimers).toBeLessThanOrEqual(3);
  if (retry) {
    if (mobile) await page.getByRole('button', { name: 'Pause quest' }).click();
    else await page.keyboard.press('Escape', { delay: 80 });
    await page.getByRole('button', { name: 'Restart from Checkpoint' }).click();
    await page.waitForFunction(() => window.__testGame.scene.keys.Level1.isBossIntroPlaying);
    await live(page);
  }
  if (!mobile) await page.locator('#quest-game').focus();
  await page.evaluate(() => {
    const scene = window.__testGame.scene.keys.Level1;
    const player = scene.player;
    const handleAttackInput = player.handleAttackInput;
    // Allow one swing per scripted input, even when automation holds a key across slow frames.
    player.handleAttackInput = function (controls) {
      const boss = scene.boss.getSprite();
      if (!this.testStrikePending || !(controls.attack || controls.justPressed.attack)
        || !boss.body.blocked.down || scene.time.now < Math.max(this.nextAttackAt, scene.boss.nextDamageAt)) return;
      this.testStrikePending = false;
      const facing = boss.x - scene.boss.leftBound >= 66 ? 1 : -1;
      this.getSprite().body.reset(boss.x - facing * 58, boss.y);
      this.facingDirection = facing;
      scene.isPlayerInvulnerable = true;
      handleAttackInput.call(this, controls);
    };
  });
  const strike = mobile ? page.getByRole('button', { name: 'Attack', exact: true }) : null;
  const touch = { pointerType: 'touch', pointerId: 1 };
  for (let hp = 12; hp > 0; hp--) {
    await page.evaluate(() => { window.__testGame.scene.keys.Level1.player.testStrikePending = true; });
    if (strike) await strike.dispatchEvent('pointerdown', touch);
    else await page.keyboard.down('x');
    try {
      await page.waitForFunction(hp => window.__testGame.scene.keys.Level1?.boss?.hp === hp - 1, hp, { timeout: 10000 });
    } finally {
      if (strike) await strike.dispatchEvent('pointerup', touch);
      else await page.keyboard.up('x');
    }
  }
  await page.waitForFunction(() => window.__testGame.scene.keys.Level1.isPortalOpen);
  const postBossCheckpoints = ['gate:first-post-render', 'gate:first-next-game-step', 'gate:first-next-physics-step'];
  await page.waitForFunction(names => {
    const entries = window.questDiagnostics.read().current;
    const reveal = entries.findLast(entry => entry.checkpoint === 'gate:activate:before');
    return reveal && names.every(name => entries.some(entry => entry.sequence > reveal.sequence && entry.checkpoint === name));
  }, postBossCheckpoints);
  const gate = await checkpoint(page);
  const approachX = await page.evaluate(() => {
    const scene = window.__testGame.scene.keys.Level1;
    const x = scene.portal.x - 130;
    scene.player.getSprite().body.reset(x, scene.portal.y);
    return x;
  });
  const completed = page.getByRole('heading', { name: 'The Golden Résumé Reclaimed' });
  if (mobile) {
    const move = page.getByRole('button', { name: 'Move right', exact: true });
    await move.dispatchEvent('pointerdown', { pointerType: 'touch', pointerId: 1 });
    await expect(completed).toBeVisible();
  } else {
    await page.locator('#quest-game').focus();
    await page.keyboard.down('ArrowRight');
    try {
      await expect(completed).toBeVisible();
    } finally {
      await page.keyboard.up('ArrowRight');
    }
  }
  const finish = await page.evaluate(() => {
    const scene = window.__testGame.scene.keys.Level1;
    return { counts: scene.gateCounts, x: scene.player.getSprite().x };
  });
  expect(finish.x).toBeGreaterThan(approachX + 20);
  expect(finish.counts).toEqual({ defeatCalls: 1, defeats: 1, portalCalls: 1, portals: 1, overlaps: 1, completions: 1 });
  return { before, combat, sustained, gate, complete: await checkpoint(page) };
}

for (const path of ['direct', 'cinematic', 'tablet']) {
  test(`boss endurance through ${path} entry`, async ({ browser, page: defaultPage, isMobile }, testInfo) => {
    test.skip(path === 'tablet' && testInfo.project.name !== 'mobile-webkit', 'Tablet profile uses WebKit');
    test.setTimeout(240000);
    const context = path === 'tablet' ? await browser.newContext({
      ...devices['iPad (gen 7)'], baseURL: testInfo.project.use.baseURL,
    }) : null;
    const page = context ? await context.newPage() : defaultPage;
    const mobile = isMobile || !!context;
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => {
      Element.prototype.requestFullscreen = undefined;
      Element.prototype.webkitRequestFullscreen = undefined;
    });
    if (path === 'tablet') {
      await page.addInitScript(() => {
        localStorage.setItem('samurai-greg-audio-settings', JSON.stringify({ muted: true, musicEnabled: false }));
      });
    }
    try {
      await observeExperiences(page);
      await mockGameApi(page);
      await page.goto('/?questDiagnostics=1');
      if (path === 'cinematic') {
        const next = page.getByRole('button', { name: 'Next chapter' });
        await expect(page.locator('[data-sg=loader]')).toHaveClass('done');
        for (let chapter = 0; chapter < 7; chapter++) {
          await next.click();
          await page.waitForFunction(chapter => {
            const state = window.__testIntro.getState();
            return state.chapter === chapter && !state.transitioning;
          }, chapter);
        }
        await page.getByRole('button', { name: 'Draw Your Sword', exact: true }).click();
        await page.locator('.sg-parallax').getByRole('button', { name: 'Begin the Quest', exact: true }).click();
      } else await play(page).click();
      if (mobile) {
        await expect(page.getByRole('heading', { name: /Rotate your device/ })).toBeVisible();
        const size = page.viewportSize();
        await page.setViewportSize({ width: size.height, height: size.width });
      }
      const begin = page.getByRole('button', { name: 'BEGIN JOURNEY', exact: true });
      await begin.click();
      const runs = [await fight(page, mobile, { retry: path === 'direct' && mobile })];
      if (mobile) {
        expect(runs[0].before).toMatchObject({ introImages: 0, introCanvases: 0 });
      }
      if (path === 'direct') {
        await page.evaluate(() => {
          const game = window.__testGame;
          const { player, boss, runTimer } = game.scene.keys.Level1;
          window.__completedQuest = { game, player, boss, elapsed: runTimer.getElapsedMs() };
        });
        await page.getByRole('button', { name: 'Play Again', exact: true }).click();
        await page.locator('#quest-game').focus();
        if (legacyIntroEnabled) await page.keyboard.press('Enter', { delay: 100 });
        await begin.click();
        await live(page);
        expect(await page.evaluate(() => {
          const game = window.__testGame;
          const scene = game.scene.keys.Level1;
          const completed = window.__completedQuest;
          return {
            sameGame: game === completed?.game,
            newPlayer: scene.player !== completed?.player,
            newBoss: scene.boss !== completed?.boss,
            timerReset: scene.runTimer.getElapsedMs() < completed?.elapsed,
            codices: scene.collectibles.length,
            bossHealth: scene.boss.hp,
            gateOpen: scene.isPortalOpen,
            counts: Object.values(scene.gateCounts),
          };
        })).toEqual({
          sameGame: true, newPlayer: true, newBoss: true, timerReset: true,
          codices: 18, bossHealth: 12, gateOpen: false, counts: [0, 0, 0, 0, 0, 0],
        });
        runs.push(await fight(page, mobile));
        expect(runs[1].before).toMatchObject({
          textures: runs[0].before.textures,
          bodies: runs[0].before.bodies,
        });
      }
      await exitFullscreenQuest(page);
      await page.locator('.portfolio-mark').click();
      // In short landscape layouts the opening precedes the lazy cinematic stage.
      await page.locator('.sg-parallax').scrollIntoViewIfNeeded();
      await expect(page.locator('[data-sg=loader]')).toHaveClass('done', { timeout: 15000 });
      await expect.poll(() => page.evaluate(() => window.__testGame.loop.running)).toBe(false);
      const events = await page.evaluate(() => window.questDiagnostics.read().current.map(event => event.checkpoint));
      expect(events).toEqual(expect.arrayContaining(['return-to-cinematic', 'boss-combat', 'boss-defeated', 'game-complete']));
      if (path === 'cinematic' && mobile) {
        expect(events).toContain('cinematic-disposed');
      }
      if (path === 'direct' && testInfo.project.name === 'mobile-webkit') {
        await page.reload();
        await play(page).click();
        await begin.click();
        runs.push(await fight(page, mobile));
        const recovered = await page.evaluate(() => window.questDiagnostics.read().previous);
        expect(recovered.some(event => event.checkpoint === 'game-complete')).toBe(true);
      }
      await testInfo.attach('resources', { body: JSON.stringify(runs, null, 2), contentType: 'application/json' });
      console.log(testInfo.project.name, path, JSON.stringify(runs));
      expect(errors).toEqual([]);
    } finally {
      if (!page.isClosed()) {
        const diagnostics = await page.evaluate(() => window.questDiagnostics?.read()).catch(() => undefined);
        if (diagnostics) await testInfo.attach('diagnostics', { body: JSON.stringify(diagnostics, null, 2), contentType: 'application/json' });
      }
      if (context) await context.close();
    }
  });
}

test('Phaser context loss pauses simulation and resumes only after rendering is restored', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium-webgl', 'Requires the WebGL test backend');
  test.setTimeout(90000);
  await observeExperiences(page);
  await mockGameApi(page);
  await page.goto('/?questDiagnostics=1');
  // The software backend can delay animation frames used by pointer actionability checks.
  await play(page).evaluate(button => button.click());
  await page.getByRole('button', { name: 'BEGIN JOURNEY', exact: true }).evaluate(button => button.click());
  await live(page);
  await page.evaluate(() => {
    const game = window.__testGame;
    window.__contextLoss = game.renderer.gl.getExtension('WEBGL_lose_context');
    window.__contextLoss.loseContext();
  });
  await expect(page.getByText('Game graphics interrupted')).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.__testGame.loop.running)).toBe(false);
  const scoreState = () => page.evaluate(() => {
    const { score, runTimer } = window.__testGame.scene.keys.Level1;
    return { score, elapsed: runTimer.getElapsedMs() };
  });
  const frozenAt = await scoreState();
  await hidden(page, true);
  await page.waitForTimeout(250);
  expect(await scoreState()).toEqual(frozenAt);
  await page.evaluate(() => window.__contextLoss.restoreContext());
  await expect(page.getByText('Game graphics interrupted')).toHaveCount(0);
  expect(await scoreState()).toEqual(frozenAt);
  await hidden(page, false);
  await live(page);
  await expect.poll(async () => (await scoreState()).elapsed).toBeGreaterThan(frozenAt.elapsed);
  const events = await page.evaluate(() => window.questDiagnostics.read().current.map(event => event.checkpoint));
  expect(events).toEqual(expect.arrayContaining(['webgl-lost', 'webgl-restored']));
});
