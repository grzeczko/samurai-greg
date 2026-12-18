import { env } from 'node:process';
import { interceptAnalytics, restoreAnalyticsPreference } from './helpers/analytics.js';
import { expect as playwrightExpect, test } from '@playwright/test';
import { exitFullscreenQuest, hidden, legacyIntroEnabled, mockGameApi, observeExperiences } from './helpers/experience.js';

const expect = playwrightExpect.configure({ timeout: 15_000 });
const storyAudio = page => page.getByRole('button', { name: /Background audio/ });
const gameAudio = page => page.getByRole('button', { name: /Game audio/ });
const begin = page => page.getByRole('button', { name: 'BEGIN JOURNEY', exact: true });
const press = (locator, mobile) => mobile ? locator.tap() : locator.click();

async function output(page) {
  return page.evaluate(() => {
    const sound = window.__testGame?.sound;
    if (sound?.masterVolumeNode && !window.__gameAnalyser) {
      window.__gameAnalyser = sound.context.createAnalyser();
      sound.masterVolumeNode.connect(window.__gameAnalyser);
    }
    const analyser = window.__gameAnalyser;
    const samples = new Float32Array(analyser?.fftSize ?? 0);
    analyser?.getFloatTimeDomainData(samples);
    return {
      cinematic: window.__soundtrackMedia.filter(media =>
        media.loop && !media.paused && !media.muted && media.volume > 0 && media.currentTime > 0).length,
      game: sound?.context?.state === 'running' && samples.some(sample => Math.abs(sample) > 0.0001),
      loops: sound?.getAll().filter(voice => !voice.pendingRemove && voice.isPlaying && voice.loop).map(voice => voice.key),
      state: sound?.context?.state,
      locked: sound?.locked,
      muted: sound?.mute,
      contexts: window.__audioContexts.length,
      paused: window.__testGame?.isPaused,
    };
  });
}

async function observeAudio(page) {
  await page.addInitScript(() => {
    window.__soundtrackMedia = [];
    window.__audioContexts = [];
    window.Audio = new Proxy(window.Audio, {
      construct(Target, args) {
        const media = new Target(...args);
        window.__soundtrackMedia.push(media);
        return media;
      },
    });
    const key = window.AudioContext ? 'AudioContext' : 'webkitAudioContext';
    window[key] = new Proxy(window[key], {
      construct(Target, args) {
        const context = new Target(...args);
        window.__audioContexts.push(context);
        return context;
      },
    });
  });
}

for (const initial of [true, false]) {
  test(`shared audio plays only in the active experience when the story starts ${initial ? 'on' : 'off'}`, async ({ page, isMobile }) => {
    test.setTimeout(100_000);
    await observeAudio(page);
    if (isMobile && !initial) {
      // Exercise WebKit's per-element authorization on the mobile remount,
      // where the previous cinematic media elements have already been released.
      await page.addInitScript(() => {
        let gesture = false;
        document.addEventListener('click', event => {
          if (!event.isTrusted) return;
          gesture = true;
          setTimeout(() => { gesture = false; }, 0);
        }, true);
        const authorized = new WeakSet();
        const play = HTMLMediaElement.prototype.play;
        HTMLMediaElement.prototype.play = function () {
          if (window.__soundtrackMedia?.includes(this)) {
            if (gesture) authorized.add(this);
            if (!authorized.has(this)) return Promise.reject(new DOMException('Media element needs a gesture', 'NotAllowedError'));
          }
          return play.call(this);
        };
      });
    }
    await mockGameApi(page);
    const analytics = env.VITE_GA_MOCK === 'true' ? await interceptAnalytics(page) : null;
    if (analytics) await restoreAnalyticsPreference(page, initial ? 'accepted' : 'rejected');
    await observeExperiences(page);
    await page.goto('/');
    const portrait = page.viewportSize();
    await expect(storyAudio(page)).toHaveAttribute('aria-pressed', 'false');
    expect(await output(page)).toMatchObject({ cinematic: 0, contexts: 0 });
    if (initial) {
      await press(storyAudio(page), isMobile);
      await expect.poll(() => output(page)).toMatchObject({ cinematic: 1 });
    } else {
      let release;
      const media = /bamboo-wind[^?]*\.mp3(?:$|\?(?!import))/;
      const held = new Promise(resolve => { release = resolve; });
      await page.route(media, async route => {
        await held;
        await route.continue();
      });
      try {
        const requested = page.waitForRequest(media);
        await press(storyAudio(page), isMobile);
        await requested;
        await press(storyAudio(page), isMobile);
        await expect(storyAudio(page)).toHaveAttribute('aria-pressed', 'false');
      } finally {
        release();
        await page.unroute(media);
      }
      await expect.poll(() => output(page)).toMatchObject({ cinematic: 0 });
      // Re-enter with a fresh document so Replay must authorize a new element.
      await page.reload();
      await expect(storyAudio(page)).toHaveAttribute('aria-pressed', 'false');
    }

    const play = page.getByRole('navigation', { name: 'Primary', exact: true })
      .getByRole('button', { name: 'Play Game', exact: true });
    await press(play, isMobile);
    if (isMobile) {
      await expect(page.getByRole('heading', { name: /Rotate your device/ })).toBeVisible();
      await page.setViewportSize({ width: portrait.height, height: portrait.width });
    }
    await expect(begin(page)).toBeVisible({ timeout: 20_000 });
    await expect.poll(() => output(page)).toMatchObject({ cinematic: 0 });
    await press(begin(page), isMobile);
    await page.waitForFunction(() => window.__testGame.scene.keys.Level1?.isGameActive);
    await expect(gameAudio(page)).toHaveAttribute('aria-pressed', String(initial));
    await expect.poll(() => output(page)).toMatchObject({ cinematic: 0, game: initial, loops: initial ? ['sfx-game-bgm'] : [] });
    const effects = await page.evaluate(async () => {
      const { SFX_KEYS } = await import('/src/game/assets.js');
      const { audioManager } = await import('/src/game/audio/AudioManager.js');
      const level = window.__testGame.scene.keys.Level1;
      return [SFX_KEYS.ATTACK, SFX_KEYS.PICKUP, SFX_KEYS.MENU_CONFIRM, SFX_KEYS.PORTAL].map(key => {
        audioManager.playSfx(level, key, { volume: 0.2 }, { minInterval: 0 });
        return level.sound.getAll(key).some(voice => voice.isPlaying);
      });
    });
    expect(effects).toEqual([initial, initial, initial, initial]);

    await exitFullscreenQuest(page);
    await hidden(page, true);
    await expect.poll(() => output(page)).toMatchObject({ cinematic: 0, game: false, paused: true });
    await hidden(page, false);
    await expect.poll(() => output(page)).toMatchObject({ cinematic: 0, game: initial, paused: false });

    // Use the canvas controls as well as the focusable equivalent. Derive hit
    // positions from the live canvas scale, including the mobile modal.
    async function canvasPress(target) {
      const hit = await page.waitForFunction(target => {
        const game = window.__testGame;
        const bounds = game.scene.keys.Level1[target]?.getBounds();
        if (!bounds || !game.input.enabled) return null;
        const canvas = game.canvas.getBoundingClientRect();
        const x = canvas.left + bounds.centerX * canvas.width / game.scale.gameSize.width;
        const y = canvas.top + bounds.centerY * canvas.height / game.scale.gameSize.height;
        // The DOM and Phaser's pointer transform must agree after rotation
        // or fullscreen exit before sending the trusted pointer gesture.
        if (document.elementFromPoint(x, y) !== game.canvas ||
            Math.abs(game.scale.transformX(x + window.scrollX) - bounds.centerX) > 2 ||
            Math.abs(game.scale.transformY(y + window.scrollY) - bounds.centerY) > 2) return null;
        return { x, y };
      }, target, { timeout: 15_000 });
      const { x, y } = await hit.jsonValue();
      await hit.dispose();
      if (isMobile) await page.touchscreen.tap(x, y);
      else await page.mouse.click(x, y);
    }
    await page.locator('#phaser-container canvas').scrollIntoViewIfNeeded();
    await canvasPress('gameSoundButton');
    await page.waitForFunction(() => {
      const panel = window.__testGame.scene.keys.Level1.gameAudioPanel;
      return panel?.visible && panel.scaleX === 1;
    }, undefined, { timeout: 15_000 });
    await canvasPress('gameSoundInlineToggle');
    await expect(gameAudio(page)).toHaveAttribute('aria-pressed', String(!initial));
    await expect.poll(() => output(page)).toMatchObject({ cinematic: 0, game: !initial, loops: initial ? [] : ['sfx-game-bgm'] });
    await gameAudio(page).press('Space');
    await expect(gameAudio(page)).toHaveAttribute('aria-pressed', String(initial));
    await gameAudio(page).press('Space');
    await expect(gameAudio(page)).toHaveAttribute('aria-pressed', String(!initial));
    await expect.poll(() => output(page)).toMatchObject({ cinematic: 0, game: !initial, loops: initial ? [] : ['sfx-game-bgm'] });

    if (initial) {
      await page.evaluate(() => window.__testGame.scene.keys.Level1.completeQuest());
      await press(page.getByRole('button', { name: 'Play Again', exact: true }), isMobile);
      if (legacyIntroEnabled) {
        await expect(page.locator('.game-phase-title')).toBeVisible();
        await expect.poll(() => output(page)).toMatchObject({ game: false, loops: [] });
        await gameAudio(page).press('Enter');
        await expect.poll(() => output(page)).toMatchObject({ game: true, loops: ['sfx-title-bgm'] });
        await gameAudio(page).press('Enter');
        await expect.poll(() => output(page)).toMatchObject({ game: false, loops: [] });
        await page.locator('#quest-game').focus();
        await page.keyboard.press('Enter', { delay: 80 });
      }
      await press(begin(page), isMobile);
      await expect(gameAudio(page)).toHaveAttribute('aria-pressed', 'false');
      await expect.poll(() => output(page)).toMatchObject({ game: false, loops: [] });
    }

    await page.evaluate(() => window.__testGame.scene.keys.Level1.completeQuest());
    await exitFullscreenQuest(page);
    await press(page.getByRole('navigation', { name: 'Game options' })
      .getByRole('button', { name: 'Replay Intro', exact: true }), isMobile);
    if (isMobile) await page.setViewportSize(portrait);
    await expect(storyAudio(page)).toHaveAttribute('aria-pressed', String(!initial));
    await expect.poll(() => output(page)).toMatchObject({ cinematic: initial ? 0 : 1, game: false });
    const contexts = await page.evaluate(() => window.__audioContexts.length);
    expect(contexts).toBeLessThanOrEqual(isMobile ? 1 : 2);
    expect(await page.evaluate(() => window.__gameBoots)).toBe(1);
    if (analytics && initial) {
      const expected = [[true, 'cinematic'], [false, 'game'], [true, 'game'], [false, 'game']];
      if (legacyIntroEnabled) expected.push([true, 'game'], [false, 'game']);
      await expect.poll(() => analytics.events('audio_toggle').map(event => [event.audio_enabled, event.experience]))
        .toEqual(expected);
    } else if (analytics) {
      expect(analytics.events('audio_toggle')).toEqual([]);
      expect(analytics.tagRequests).toEqual([]);
    }

    await page.reload();
    await expect(storyAudio(page)).toHaveAttribute('aria-pressed', String(!initial));
    const subsequent = await page.context().newPage();
    try {
      await subsequent.goto('/');
      await expect(storyAudio(subsequent)).toHaveAttribute('aria-pressed', String(!initial));
    } finally {
      await subsequent.close();
    }
  });
}

test('game audio recovers from a denied or stalled Web Audio resume on the original context', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium' || legacyIntroEnabled, 'Exercise Chromium Web Audio on direct game entry');
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await observeAudio(page);
  await mockGameApi(page);
  await observeExperiences(page);
  await page.addInitScript(() => {
    const resume = AudioContext.prototype.resume;
    AudioContext.prototype.resume = function () {
      if (window.blockResume === 'deny') return Promise.reject(new DOMException('Gesture required', 'NotAllowedError'));
      if (window.blockResume === 'stall') return new Promise(() => {});
      window.resumeActivation = navigator.userActivation.isActive;
      return resume.call(this);
    };
  });
  await page.goto('/');
  await storyAudio(page).click();
  await expect.poll(() => output(page)).toMatchObject({ cinematic: 1 });
  const play = page.getByRole('navigation', { name: 'Primary', exact: true }).getByRole('button', { name: 'Play Game', exact: true });
  await play.click();
  await expect(begin(page)).toBeVisible();
  await page.evaluate(async () => {
    window.blockResume = 'deny';
    await window.__testGame.sound.context.suspend();
  });
  await begin(page).click();
  await expect(gameAudio(page)).toHaveAttribute('aria-pressed', 'true');
  const retry = page.getByRole('button', { name: 'Enable audio', exact: true });
  const playing = { cinematic: 0, state: 'running', locked: false, muted: false, game: true, loops: ['sfx-game-bgm'], contexts: 1 };
  await expect(retry).toBeVisible({ timeout: 4000 });
  expect(await output(page)).toMatchObject({ state: 'suspended', game: false, loops: [] });
  await page.evaluate(() => { window.blockResume = null; });
  await retry.click();
  await expect.poll(() => output(page)).toMatchObject(playing);
  await expect(retry).toBeHidden();

  await gameAudio(page).press('Space');
  await page.evaluate(async () => {
    window.__testGame.sound.locked = true;
    window.blockResume = 'stall';
    window.resumeActivation = null;
    await window.__testGame.sound.context.suspend();
  });
  await gameAudio(page).press('Space');
  await expect(retry).toBeVisible({ timeout: 4000 });
  expect(await output(page)).toMatchObject({ state: 'suspended', game: false, loops: [] });
  await page.evaluate(() => { window.blockResume = null; });
  await gameAudio(page).press('Space');
  await gameAudio(page).press('Space');
  await expect.poll(() => output(page)).toMatchObject(playing);
  expect(await page.evaluate(() => window.resumeActivation)).toBe(true);
  await expect(retry).toBeHidden();

  // The device may recover after the original promise has timed out.
  await gameAudio(page).press('Space');
  await page.evaluate(async () => {
    window.blockResume = 'stall';
    await window.__testGame.sound.context.suspend();
  });
  await gameAudio(page).press('Space');
  await expect(retry).toBeVisible({ timeout: 4000 });
  await page.evaluate(() => {
    window.blockResume = null;
    return AudioContext.prototype.resume.call(window.__testGame.sound.context);
  });
  await expect.poll(() => output(page)).toMatchObject(playing);
  await expect(retry).toBeHidden();

  for (let trip = 0; trip < 2; trip++) {
    await exitFullscreenQuest(page);
    await page.getByRole('navigation', { name: 'Game options' }).getByRole('button', { name: 'Replay Intro', exact: true }).click();
    await expect.poll(() => output(page)).toMatchObject({ cinematic: 1, game: false, loops: [], state: 'suspended' });
    await play.click();
    await expect.poll(() => output(page)).toMatchObject(playing);
  }
  expect(errors).toEqual([]);
});
