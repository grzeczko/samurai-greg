import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { env } from 'node:process';
import { test, expect, devices } from '@playwright/test';
import { resumePowerups } from '../src/data/resumePowerups.js';
import { mockGameApi, observeExperiences } from './helpers/experience.js';

const layouts = {
  desktop: [1440, 900],
  laptop: [1366, 768],
  'short laptop': [1024, 560],
  tablet: [810, 1080],
  portrait: [390, 844],
  'compact portrait': [320, 568],
  landscape: [844, 390],
  fullscreen: [1280, 720],
};
const coverage = {
  chromium: Object.keys(layouts),
  webkit: ['desktop'],
  firefox: ['desktop'],
  'mobile-webkit': ['portrait', 'landscape'],
  'mobile-chromium': ['portrait', 'landscape'],
};
const screenshotEntries = {
  desktop: ['general-assembly', 'music-battle-x', 'skills-cloud', 'selected-achievements'],
  laptop: ['msg'],
  tablet: ['deloitte'],
  portrait: ['ccsu', 'music-battle-x', 'skills-backend'],
  'compact portrait': ['music-battle-x'],
  landscape: ['music-battle-x'],
  fullscreen: ['music-battle-x'],
};
const sectionNames = {
  education: 'Study & training', skills: 'Applications', experience: 'Responsibilities & accomplishments',
  earlier: 'Responsibilities & accomplishments', achievements: 'Highlights',
};

const dimensions = ([width, height]) => ({ width, height });

async function startGame(page, { embedded = true } = {}) {
  if (embedded) {
    await page.addInitScript(() => {
      Element.prototype.requestFullscreen = undefined;
      Element.prototype.webkitRequestFullscreen = undefined;
    });
  }
  await observeExperiences(page);
  await mockGameApi(page);
  await page.goto('/');
  await page.getByRole('navigation', { name: 'Primary' }).getByRole('button', { name: 'Play Game', exact: true }).click();
  const begin = page.getByRole('button', { name: 'BEGIN JOURNEY', exact: true });
  await expect(begin).toBeVisible({ timeout: 15000 });
  await begin.click();
  await page.waitForFunction(() => window.__testGame?.scene.keys.Level1?.isGameActive);
  await page.locator('#quest-game').focus();
}

async function playState(page) {
  return page.evaluate(() => {
    const game = window.__testGame;
    const scene = game.scene.keys.Level1;
    return {
      active: scene.isGameActive,
      physicsPaused: scene.physics.world.isPaused,
      keyboard: game.input.keyboard.enabled,
      attack: scene.player?.getSwordHitbox()?.body?.enable,
      time: scene.runTimer.getElapsedMs(),
      x: scene.player?.getSprite()?.x,
      score: scene.score,
    };
  });
}

async function collect(page, id, fixture) {
  await page.waitForFunction(() => window.__testGame.scene.keys.Level1.isGameActive);
  await page.evaluate(async ({ id, fixture }) => {
    const { eventBridge } = await import('/src/game/events.js');
    const scene = window.__testGame.scene.keys.Level1;
    const collectible = scene.collectibles.find(item => item.powerup.id === id);
    if (fixture) collectible.powerup = fixture;
    const reward = window.__codexReward = { events: [], bursts: 0 };
    eventBridge.once('codex:open', data => reward.events.push(['open', data.id, data.rarity]));
    const confirm = data => {
      reward.events.push([data.action, data.id, data.rarity]);
      if (data.action === 'continue') eventBridge.off('codex:confirm', confirm);
    };
    eventBridge.on('codex:confirm', confirm);
    const burst = collectible.visuals.burst.bind(collectible.visuals);
    collectible.visuals.burst = () => { reward.bursts++; burst(); };
    scene.player.releaseInput();
    scene.onCollectibleCollected(collectible);
    // A second collision must leave the existing count and reward unchanged.
    scene.onCollectibleCollected(collectible);
  }, { id, fixture });
  return page.getByRole('dialog', { name: (fixture ?? resumePowerups.find(entry => entry.id === id)).title, exact: true });
}

async function verifyContent(dialog, entry) {
  const reader = dialog.getByRole('region');
  await expect(dialog.getByRole('heading', { name: entry.title, exact: true, level: 3 })).toBeVisible();
  const section = entry.category === 'Technology' ? 'Applications'
    : entry.category === 'References' ? 'References' : sectionNames[entry.section];
  await expect(reader.getByRole('heading', { name: section, exact: true })).toBeVisible();
  const detail = entry.detail || entry.description;
  if (detail) await expect(reader.locator('.codex-folio__detail')).toHaveText(detail);
  await expect(reader.locator('.codex-folio__list li')).toHaveText(entry.bullets || entry.resumeBullets || []);
  await expect(reader.locator('.codex-folio__tags li')).toHaveText(entry.technologies || []);
  const link = dialog.getByRole('link');
  await expect(link).toHaveCount(entry.url ? 1 : 0);
  if (entry.url) {
    await expect(link).toHaveAccessibleName(entry.urlLabel || 'Visit Site');
    await expect(link).toHaveAttribute('href', new URL(entry.url).href);
    await expect(link).toHaveAttribute('target', '_blank');
  }
  await expect(dialog).toHaveAttribute('data-rarity', entry.rarity || 'default');
  if (entry.dates) await expect(dialog.getByText(entry.dates, { exact: true })).toBeVisible();
  if (entry.id === 'music-battle-x') {
    await expect(dialog.getByText(entry.subtitle, { exact: true })).toBeVisible();
    await expect(dialog.getByText(/^(Founder|Founder Role)$/)).toHaveCount(0);
  }
}

async function measure(dialog) {
  return dialog.evaluate(panel => {
    const reader = panel.querySelector('section');
    const footer = panel.querySelector('footer');
    const cue = footer.querySelector('.codex-folio__scroll-cue');
    const rect = panel.getBoundingClientRect();
    const style = getComputedStyle(reader);
    const viewport = window.visualViewport;
    const within = (box, bounds) => box.top >= bounds.top - 1 && box.bottom <= bounds.bottom + 1
      && box.left >= bounds.left - 1 && box.right <= bounds.right + 1;
    const contained = within(rect, {
      top: viewport.offsetTop, left: viewport.offsetLeft,
      bottom: viewport.offsetTop + viewport.height, right: viewport.offsetLeft + viewport.width,
    });
    return {
      panel: [Math.round(rect.width), Math.round(rect.height)],
      reader: [reader.clientWidth, reader.clientHeight],
      scrollHeight: reader.scrollHeight,
      scrollTop: reader.scrollTop,
      overflow: reader.scrollHeight - reader.clientHeight > 1,
      horizontalOverflow: reader.scrollWidth - reader.clientWidth > 1,
      cue: getComputedStyle(cue).visibility === 'visible',
      cueClearsText: cue.getBoundingClientRect().top >= reader.getBoundingClientRect().bottom,
      font: parseFloat(style.fontSize),
      lineHeight: parseFloat(style.lineHeight),
      footerHeight: footer.getBoundingClientRect().height,
      actionsVisible: [...footer.querySelectorAll('a, button')].every(action => {
        const box = action.getBoundingClientRect();
        return within(box, rect) && box.width >= 44 && box.height >= 44;
      }),
      contained,
    };
  });
}

async function swipeReader(page, reader) {
  const box = await reader.boundingBox();
  const client = await page.context().newCDPSession(page);
  const x = Math.round(box.x + box.width / 2);
  const y = Math.round(box.y + box.height * .75);
  try {
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let i = 1; i <= 8; i++) {
      await client.send('Input.dispatchTouchEvent', {
        type: 'touchMove', touchPoints: [{ x, y: y - Math.round(box.height * .5 * i / 8) }],
      });
    }
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } finally {
    await client.detach();
  }
}

for (const [layout, size] of Object.entries(layouts)) {
  test(`all 18 collectible codices fit and preserve the game in ${layout}`, async ({ browser, browserName }, testInfo) => {
    test.skip(!coverage[testInfo.project.name]?.includes(layout), 'Covered in the designated browser projects');
    test.setTimeout(120000);
    const portrait = ['tablet', 'portrait', 'compact portrait'].includes(layout);
    const touch = portrait || layout === 'landscape';
    const device = devices[layout === 'tablet' ? 'iPad (gen 7)' : 'iPhone 13'];
    const startSize = portrait ? [...size].reverse() : size;
    const context = await browser.newContext({
      ...(touch ? { ...device, deviceScaleFactor: 1 } : {}),
      reducedMotion: 'reduce', baseURL: testInfo.project.use.baseURL, viewport: dimensions(startSize),
    });
    try {
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await startGame(page, { embedded: layout !== 'fullscreen' });
      if (layout === 'fullscreen') {
        const stage = page.locator('.game-stage-shell__frame');
        await stage.evaluate(frame => frame.addEventListener('click', () => frame.requestFullscreen(), { once: true }));
        await stage.click({ position: { x: 30, y: 30 } });
        await expect.poll(() => stage.evaluate(frame => document.fullscreenElement === frame)).toBe(true);
      }
      const ids = await page.evaluate(() => window.__testGame.scene.keys.Level1.levelPowerups.map(entry => entry.id));
      expect(ids).toHaveLength(18);
      const metrics = {};
      for (const [index, id] of ids.entries()) {
        await test.step(id, async () => {
          if (portrait && index > 0) await page.setViewportSize(dimensions(startSize));
          const entry = resumePowerups.find(item => item.id === id);
          const dialog = await collect(page, id);
          const reader = dialog.getByRole('region');
          const action = dialog.getByRole('button', { name: 'Continue Journey' });
          await expect(reader).toBeFocused();
          if (portrait) await page.setViewportSize(dimensions(size));
          await page.evaluate(() => document.fonts.ready);
          await verifyContent(dialog, entry);
          await expect.poll(() => measure(dialog)).toMatchObject({
            scrollTop: 0, horizontalOverflow: false, cueClearsText: true, actionsVisible: true, contained: true,
          });
          const metric = metrics[id] = await measure(dialog);
          expect(metric.reader[1]).toBeGreaterThan(45);
          expect(metric.footerHeight).toBeLessThanOrEqual(62);
          expect(metric.font).toBeGreaterThanOrEqual(15);
          expect(metric.lineHeight / metric.font).toBeCloseTo(1.54, 1);
          await expect.poll(async () => (await measure(dialog)).cue).toBe(metric.overflow);
          const scene = await playState(page);
          expect(scene).toMatchObject({ active: false, physicsPaused: true, keyboard: false, attack: false, score: (index + 1) * 100 });
          const captureDir = env.CODEX_CAPTURE_DIR;
          if (captureDir && testInfo.project.name === 'chromium' && screenshotEntries[layout]?.includes(id)) {
            await mkdir(captureDir, { recursive: true });
            await page.screenshot({ path: join(captureDir, `${layout.replaceAll(' ', '-')}-${id}.png`) });
          }
          if (id === 'music-battle-x') {
            expect(metric.overflow).toBe(true);
            await page.keyboard.press('End');
            await expect.poll(async () => (await measure(dialog)).cue).toBe(false);
            expect((await measure(dialog)).scrollTop).toBeGreaterThan(0);
            if (captureDir && testInfo.project.name === 'chromium' && layout === 'portrait') {
              await page.screenshot({ path: join(captureDir, 'portrait-music-battle-x-bottom.png') });
            }
            await page.keyboard.press('Home');
            await expect.poll(async () => (await measure(dialog)).cue).toBe(true);
            if (touch && browserName === 'chromium') await swipeReader(page, reader);
            else if (!touch && layout === 'desktop') {
              await reader.hover();
              await page.mouse.wheel(0, 340);
            }
            if ((touch && browserName === 'chromium') || (!touch && layout === 'desktop')) {
              await expect.poll(async () => (await measure(dialog)).scrollTop).toBeGreaterThan(0);
            }
            await page.keyboard.press('ArrowRight');
            await page.keyboard.press('x');
            await page.keyboard.press('Escape');
            await expect(dialog).toBeVisible();
            expect(await playState(page)).toEqual(scene);
          }
          if (layout === 'desktop' && id === 'general-assembly') {
            await context.route('https://generalassemb.ly/**', route => route.fulfill({ body: 'Configured external destination' }));
            await page.keyboard.press('Tab');
            await expect(dialog.getByRole('link')).toBeFocused();
            const [popup] = await Promise.all([page.waitForEvent('popup'), page.keyboard.press('Enter')]);
            await popup.waitForURL('https://generalassemb.ly/');
            await popup.close();
            await expect(dialog).toBeVisible();
            expect(await playState(page)).toEqual(scene);
            await page.keyboard.press('Tab');
            await expect(action).toBeFocused();
            await page.keyboard.press('Shift+Tab');
            await expect(dialog.getByRole('link')).toBeFocused();
            await page.keyboard.press('Tab');
            await expect(action).toBeFocused();
            await page.keyboard.press('Enter');
          } else if (!touch && ['ccsu', 'music-battle-x'].includes(id)) {
            const key = id === 'ccsu' ? 'Enter' : 'Space';
            await reader.focus();
            await page.keyboard.down(key);
            await page.keyboard.down(key);
            await expect(dialog).toBeVisible();
            expect(await playState(page)).toEqual(scene);
            await page.keyboard.up(key);
          } else if (touch) await action.tap();
          else await action.click();
          await expect(dialog).toHaveCount(0);
          await expect.poll(() => playState(page)).toMatchObject({ active: true, physicsPaused: false, keyboard: true });
          await expect(page.locator('.game-stage-progress')).toHaveText(`Skills collected: ${index + 1} / 18`);
          const reward = await page.evaluate(() => window.__codexReward);
          expect(reward).toEqual({
            bursts: 1,
            events: [
              ['open', id, entry.rarity],
              ...(layout === 'desktop' && id === 'general-assembly' ? [['visit-site', id, entry.rarity]] : []),
              ['continue', id, entry.rarity],
            ],
          });
        });
      }
      expect(errors).toEqual([]);
      if (env.CODEX_CAPTURE_DIR) {
        await mkdir(env.CODEX_CAPTURE_DIR, { recursive: true });
        await writeFile(join(env.CODEX_CAPTURE_DIR, `${testInfo.project.name}-${layout.replaceAll(' ', '-')}.json`),
          JSON.stringify(metrics, null, 2));
      }
    } finally {
      await context.close();
    }
  });
}

test('catalog records and rarity variants outside the level render with their own content', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium', 'Desktop catalog fallback coverage');
  await startGame(page);
  const ids = await page.evaluate(() => window.__testGame.scene.keys.Level1.levelPowerups.map(entry => entry.id));
  const outsideLevel = resumePowerups.filter(entry => !ids.includes(entry.id));
  const variants = ['common', 'legendary', undefined].map(rarity => ({
    ...resumePowerups[0], id: `qa-${rarity ?? 'default'}`, rarity,
  }));
  const colors = [];
  for (const [index, entry] of [...outsideLevel, ...variants].entries()) {
    const dialog = await collect(page, ids[index], entry);
    await verifyContent(dialog, entry);
    if (variants.includes(entry)) {
      colors.push(await dialog.locator('.codex-folio__seal').evaluate(seal => getComputedStyle(seal).color));
      const label = entry.rarity ? entry.rarity[0].toUpperCase() + entry.rarity.slice(1) : 'Recovered';
      await expect(dialog.locator('.codex-folio__rarity')).toHaveText(label);
    }
    await dialog.getByRole('button', { name: 'Continue Journey' }).click();
    await expect(dialog).toHaveCount(0);
  }
  expect(new Set(colors).size).toBe(variants.length);
});

test('reward particles and audible UI cues play through the codex pause', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium', 'Instrument the live Web Audio context in Chromium');
  await startGame(page);
  await page.evaluate(() => {
    const game = window.__testGame;
    const play = game.sound.play.bind(game.sound);
    window.__codexSounds = [];
    game.sound.play = (key, config) => {
      const played = play(key, config);
      window.__codexSounds.push({ key, played, state: game.sound.context.state, volume: config.volume });
      return played;
    };
  });
  const dialog = await collect(page, 'music-battle-x');
  await expect(dialog).toBeVisible();
  const soundNames = () => page.evaluate(() => window.__codexSounds
    .filter(sound => sound.played && sound.state === 'running' && sound.volume > 0).map(sound => sound.key));
  await expect.poll(soundNames).toEqual(expect.arrayContaining(['sfx-pickup', 'sfx-menu-confirm', 'sfx-portal']));
  const rewardParticles = () => page.evaluate(() => window.__testGame.scene.keys.Level1.children.list
    .filter(child => child.type === 'Arc' && child.depth === 30).length);
  expect(await rewardParticles()).toBe(7);
  const duration = await dialog.evaluate(panel => getComputedStyle(panel).animationDuration);
  expect(parseFloat(duration)).toBeGreaterThan(0);
  const action = dialog.getByRole('button', { name: 'Continue Journey' });
  await dialog.evaluate(panel => Promise.all(panel.getAnimations().map(animation => animation.finished)));
  await action.hover();
  await expect.poll(soundNames).toContain('sfx-menu-hover');
  await action.click();
  await expect.poll(async () => (await soundNames()).filter(key => key === 'sfx-menu-confirm').length).toBe(2);
  await expect.poll(rewardParticles).toBe(0);
});
