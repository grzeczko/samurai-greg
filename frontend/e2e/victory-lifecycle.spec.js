import { expect, test } from '@playwright/test';
import { mockGameApi, observeExperiences, gameEntryScene, replayPhase } from './helpers/experience.js';

for (const replayFullscreen of [true, false]) {
  test(`mobile victory sleeps Phaser and Play Again preserves ${replayFullscreen ? 'fullscreen' : 'inline'}`, async ({ page, isMobile }) => {
    test.skip(!isMobile, 'Exercises the mobile landscape viewport presentation');
    await page.emulateMedia({ reducedMotion: replayFullscreen ? 'no-preference' : 'reduce' });
    const portrait = page.viewportSize();
    await page.setViewportSize({ width: portrait.height, height: portrait.width });
    await page.addInitScript(() => {
      window.fullscreenRequests = 0;
      Element.prototype.requestFullscreen = () => {
        window.fullscreenRequests++;
        return Promise.reject(new DOMException('Fullscreen disabled in this test', 'NotAllowedError'));
      };
    });
    await mockGameApi(page);
    await observeExperiences(page);
    await page.goto('/');
    await page.locator('.epilogue-invitation').getByRole('button', { name: 'Play Game' }).click();
    await page.getByRole('button', { name: 'Begin Journey' }).tap();
    await page.waitForFunction(() => window.__testGame?.scene.keys.Level1?.isGameActive);

    const stage = page.locator('.game-stage-shell__frame');
    const shell = page.locator('.game-shell--integrated');
    const overlay = stage.getByRole('region', { name: 'The Golden Résumé Reclaimed' });
    await expect(shell).toHaveAttribute('data-game-fullscreen', 'true');

    await page.evaluate(() => {
      const game = window.__testGame;
      const sound = game.sound;
      const update = sound.update;
      window.victorySoundUpdates = 0;
      sound.update = function (...args) {
        if (!game.loop.running) window.victorySoundUpdates++;
        return update.apply(this, args);
      };
      // Enter the completion handler without replaying the entire boss encounter.
      game.scene.keys.Level1.completeQuest();
    });

    await expect(overlay).toBeVisible();
    await expect(shell).toHaveAttribute('data-game-fullscreen', 'true');
    expect(await overlay.evaluate(screen => screen.scrollTop)).toBe(0);
    const registration = overlay.getByRole('button', { name: 'Record My Run' }).and(overlay.locator('.victory-register-shortcut'));
    expect(await page.evaluate(() => document.activeElement.tagName)).not.toBe('INPUT');
    if (await registration.isVisible()) {
      await expect(registration).toBeInViewport({ ratio: 1 });
      await registration.tap();
      await expect(overlay.getByRole('heading', { name: 'Claim Your Place in History' })).toBeFocused();
    }
    await expect(overlay.getByLabel('Display name')).toBeInViewport();
    await page.waitForFunction(() => {
      const game = window.__testGame;
      return !game.loop.running && !game.input.enabled && !game.input.keyboard.enabled;
    });
    await expect.poll(() => page.evaluate(() => window.victorySoundUpdates)).toBeGreaterThan(1);
    const completedFrame = await page.evaluate(() => window.__testGame.getFrame());

    const name = overlay.getByLabel('Display name');
    await name.fill('Mobile QA');
    await page.setViewportSize(portrait);
    await expect(shell).toHaveClass(/game-shell--portrait/);
    await expect(overlay).toBeVisible();
    expect((await overlay.boundingBox()).height).toBeGreaterThanOrEqual(300);
    await expect(name).toHaveValue('Mobile QA');
    await page.setViewportSize({ width: portrait.height, height: portrait.width });
    await expect(shell).toHaveAttribute('data-game-fullscreen', 'true');

    const close = stage.getByRole('button', { name: 'Exit fullscreen', exact: true });
    await close.tap();
    await expect(shell).not.toHaveAttribute('data-game-fullscreen', 'true');
    await expect(name).toHaveValue('Mobile QA');
    if (replayFullscreen) {
      await page.getByRole('button', { name: 'Fullscreen', exact: true }).tap();
      await expect(shell).toHaveAttribute('data-game-fullscreen', 'true');
    }

    const replay = overlay.getByRole('button', { name: 'Play Again' });
    await replay.scrollIntoViewIfNeeded();
    expect(await overlay.evaluate(element => element.scrollTop)).toBeGreaterThan(0);
    expect(await page.evaluate(() => window.__testGame.getFrame())).toBe(completedFrame);
    await replay.tap();

    if (replayFullscreen) await expect(shell).toHaveAttribute('data-game-fullscreen', 'true');
    else await expect(shell).not.toHaveAttribute('data-game-fullscreen', 'true');
    await expect(shell).toHaveClass(new RegExp(replayPhase));
    await page.waitForFunction(scene => {
      const game = window.__testGame;
      return game.scene.isActive(scene) && game.loop.running && game.input.enabled;
    }, gameEntryScene);
    expect(await page.evaluate(() => window.__testGame.getFrame())).toBeGreaterThan(completedFrame);
    expect(await page.evaluate(() => window.__gameBoots)).toBe(1);
    expect(await page.evaluate(() => window.fullscreenRequests)).toBe(0);
  });
}

test('victory audio plays and completes while desktop Phaser frames are suspended', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Verifies desktop Web Audio while emulated mobile tests exercise presentation');
  await mockGameApi(page);
  await observeExperiences(page);
  await page.goto('/');
  await page.getByRole('navigation', { name: 'Primary' }).getByRole('button', { name: 'Play Game' }).click();
  await page.getByRole('button', { name: 'Begin Journey' }).click();
  await page.waitForFunction(() => {
    const game = window.__testGame;
    return game?.scene.keys.Level1?.isGameActive && game.sound.context?.state === 'running';
  });

  await page.evaluate(() => {
    const game = window.__testGame;
    const context = game.sound.context;
    const key = 'victory-audio-probe';
    game.cache.audio.add(key, context.createBuffer(1, context.sampleRate, context.sampleRate));
    const loop = game.sound.add(key);
    const cue = game.sound.add(key);
    window.victoryAudioProbe = { loop, cue, loopedWithoutFrames: false, cueEndedWithoutFrames: false };
    loop.on('looped', () => { if (!game.loop.running) window.victoryAudioProbe.loopedWithoutFrames = true; });
    cue.once('complete', () => { window.victoryAudioProbe.cueEndedWithoutFrames = !game.loop.running; });
    loop.play({ loop: true });
    cue.play();
    game.scene.keys.Level1.completeQuest();
  });

  await expect(page.getByRole('heading', { name: 'The Golden Résumé Reclaimed' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Exit Full Screen', exact: true })).toBeVisible();
  await page.waitForFunction(() => {
    const { loopedWithoutFrames, cueEndedWithoutFrames } = window.victoryAudioProbe;
    return loopedWithoutFrames && cueEndedWithoutFrames;
  });
  await page.evaluate(() => {
    window.victoryAudioProbe.loop.destroy();
    window.victoryAudioProbe.cue.destroy();
  });
  await page.getByRole('button', { name: 'Play Again', exact: true }).click();
  await page.waitForFunction(scene => window.__testGame.scene.isActive(scene) && window.__testGame.loop.running, gameEntryScene);
  await expect(page.getByRole('button', { name: 'Exit Full Screen', exact: true })).toBeVisible();
  expect(await page.evaluate(() => window.__gameBoots)).toBe(1);
});
