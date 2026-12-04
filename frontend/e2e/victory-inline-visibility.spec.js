import { expect, test } from '@playwright/test';
import { writeFile } from 'node:fs/promises';
import { beginQuest, exitFullscreenQuest, mockGameApi, observeExperiences } from './helpers/experience.js';

const viewports = [
  { width: 1920, height: 1080 },
  { width: 1440, height: 900 },
  { width: 1280, height: 720 },
];

async function connectLeaderboard(page, backend) {
  if (!backend) {
    await mockGameApi(page);
    return;
  }
  // The live-API test must only write to a loopback test database.
  const origin = new URL(backend);
  expect(['127.0.0.1', 'localhost']).toContain(origin.hostname);
  await page.route('**/api/**', async route => {
    const request = new URL(route.request().url());
    if (!/^\/api\/high-scores(?:\/session(?:\/[a-f0-9-]+)?)?$/.test(request.pathname)) {
      await route.abort();
      return;
    }
    const response = await route.fetch({ url: new URL(request.pathname + request.search, origin).href });
    await route.fulfill({ response });
  });
}

async function finishQuest(page, minimumTime) {
  const levelReady = () => page.waitForFunction(() => window.__testGame.scene.keys.Level1.isGameActive);
  // Accelerate traversal only. Gameplay collects each real codex, defeats
  // the active boss through damage, and enters the actual exit portal.
  for (let collected = 1; collected <= 18; collected++) {
    await page.evaluate(() => {
      const scene = window.__testGame.scene.keys.Level1;
      const { x, y } = scene.collectibles[0].getSprite();
      scene.player.getSprite().body.reset(x, y);
    });
    const codex = page.getByRole('button', { name: 'Continue Journey' });
    await expect(codex).toBeVisible();
    await page.evaluate(() => {
      const { player, currentCheckpoint: { x, y } } = window.__testGame.scene.keys.Level1;
      player.getSprite().body.reset(x, y);
    });
    await codex.click();
    await levelReady();
  }
  await page.evaluate(() => {
    const scene = window.__testGame.scene.keys.Level1;
    scene.player.getSprite().body.reset(scene.bossTrigger.x, scene.boss.spawnY);
    scene.isPlayerInvulnerable = true;
  });
  await page.waitForFunction(minimum => {
    const scene = window.__testGame.scene.keys.Level1;
    return scene.isBossEncounterStarted && !scene.isBossIntroPlaying && scene.runTimer.getElapsedMs() >= minimum;
  }, minimumTime);
  const hitsRequired = await page.evaluate(() => window.__testGame.scene.keys.Level1.boss.hp);
  for (let hit = 0; hit < hitsRequired; hit++) {
    await page.waitForFunction(() => {
      const scene = window.__testGame.scene.keys.Level1;
      return scene.time.now >= scene.boss.nextDamageAt;
    });
    await page.evaluate(() => {
      const scene = window.__testGame.scene.keys.Level1;
      scene.damageBoss(scene.player.getSprite().x, 55, 'QA hit');
    });
  }
  await page.waitForFunction(() => window.__testGame.scene.keys.Level1.isPortalOpen);
  return page.evaluate(() => {
    const beforePortal = window.scrollY;
    const { player, portal } = window.__testGame.scene.keys.Level1;
    player.getSprite().body.reset(portal.x, portal.y);
    return beforePortal;
  });
}

async function measureVictory(victory) {
  return victory.evaluate(screen => {
    const rect = element => {
      const { left, top, right, bottom, width, height } = element.getBoundingClientRect();
      return { left, top, right, bottom, width, height };
    };
    const frame = rect(screen);
    const nav = document.querySelector('.portfolio-nav');
    const visible = {
      left: Math.max(0, frame.left),
      right: Math.min(window.innerWidth, frame.right),
      top: Math.max(0, frame.top, nav?.getBoundingClientRect().bottom ?? 0),
      bottom: Math.min(window.innerHeight, frame.bottom),
    };
    const controls = {
      heading: '#quest-victory-title',
      codices: '.victory-stats > div:nth-child(1)',
      officialTime: '.victory-stats > div:nth-child(2)',
      rank: '.victory-stats > div:nth-child(3)',
      displayName: 'input[autocomplete="name"]',
      location: 'input[autocomplete="address-level2"]',
      privacy: '.victory-privacy',
      record: '.victory-form button[type="submit"]',
    };
    const measurements = Object.fromEntries(Object.entries(controls).map(([key, selector]) => {
      const element = screen.querySelector(selector);
      const bounds = rect(element);
      const hit = document.elementFromPoint((bounds.left + bounds.right) / 2, (bounds.top + bounds.bottom) / 2);
      return [key, {
        ...bounds,
        fullyVisible: bounds.width > 0 && bounds.height > 0
          && bounds.left >= visible.left - .5 && bounds.right <= visible.right + .5
          && bounds.top >= visible.top - .5 && bounds.bottom <= visible.bottom + .5,
        receivesPointer: element.contains(hit),
      }];
    }));
    const hero = screen.querySelector('.victory-hero');
    return {
      viewport: [window.innerWidth, window.innerHeight],
      frame, visible, controls: measurements,
      overlayScrollTop: screen.scrollTop,
      documentScrollTop: window.scrollY,
      desktopFullscreen: screen.closest('.game-shell--integrated').hasAttribute('data-game-fullscreen'),
      nativeFullscreen: Boolean(document.fullscreenElement || document.webkitFullscreenElement),
      containerType: getComputedStyle(screen).containerType,
      heroHeight: hero.getBoundingClientRect().height,
      heroDisplay: getComputedStyle(hero.querySelector('.victory-hero-frame')).display,
      frameMinHeight: getComputedStyle(screen.parentElement).minHeight,
    };
  });
}

for (const viewport of viewports) {
  test(`ranked inline victory fits without scrolling at ${viewport.width} × ${viewport.height}`, async ({ page, isMobile }, testInfo) => {
    test.skip(isMobile, 'Desktop inline acceptance');
    test.setTimeout(105000);
    await page.setViewportSize(viewport);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const backend = process.env.VICTORY_TEST_API;
    await connectLeaderboard(page, backend);
    await observeExperiences(page);
    await page.goto('/');
    await beginQuest(page);
    await exitFullscreenQuest(page);
    await expect(page.locator('.game-shell--integrated')).not.toHaveAttribute('data-game-fullscreen', 'true');
    await expect(page.locator('.game-hud-strip')).toBeVisible();
    const beforePortal = await finishQuest(page, backend ? 31000 : 0);

    const victory = page.getByRole('region', { name: 'The Golden Résumé Reclaimed' });
    await expect(victory.getByRole('button', { name: 'Record My Run' })).toBeAttached();
    await expect(victory.locator('.victory-stats')).toContainText('18 / 18');
    const officialTime = await page.evaluate(() => {
      const scene = window.__testGame.scene.keys.Level1;
      return scene.runTimer.formatElapsedTime(scene.completionTimeMs);
    });
    await expect(victory.locator('.victory-stats')).toContainText(officialTime);
    await expect(victory.locator('.victory-stats')).toContainText('Provisional rank');
    await page.evaluate(() => document.fonts.ready);
    const result = { ...await measureVictory(victory), beforePortal };
    await writeFile(testInfo.outputPath('initial-visibility.json'), JSON.stringify(result, null, 2));
    // A viewport screenshot does not scroll the page or the overlay.
    await page.screenshot({ path: testInfo.outputPath('initial-victory.png') });
    expect(result.overlayScrollTop).toBe(0);
    expect(result.desktopFullscreen).toBe(false);
    expect(result.nativeFullscreen).toBe(false);
    for (const [label, bounds] of Object.entries(result.controls)) {
      expect.soft(bounds.fullyVisible, `${label} should fit in the visible game frame`).toBe(true);
    }
    expect(await page.getByRole('button', { name: 'Controls', exact: true }).count()).toBe(0);
    expect(await page.locator('.game-hud-strip').count()).toBe(0);
    expect(await page.getByRole('button', { name: 'Full Screen', exact: true }).count()).toBe(1);

    for (const [key, value] of [['displayName', `Inline QA ${viewport.width}`], ['location', 'Isolated test']]) {
      const { left, right, top, bottom, receivesPointer } = result.controls[key];
      expect(receivesPointer).toBe(true);
      await page.mouse.click((left + right) / 2, (top + bottom) / 2);
      await page.keyboard.type(value);
    }
    const submit = result.controls.record;
    expect(submit.receivesPointer).toBe(true);
    expect(await victory.evaluate(screen => screen.scrollTop)).toBe(0);
    const responsePromise = page.waitForResponse(response =>
      new URL(response.url()).pathname === '/api/high-scores' && response.request().method() === 'POST');
    await page.mouse.click((submit.left + submit.right) / 2, (submit.top + submit.bottom) / 2);
    const response = await responsePromise;
    expect(response.ok()).toBe(true);
    const score = await response.json();
    expect(score).toMatchObject({ accepted: true, score: { player_name: `Inline QA ${viewport.width}` } });
    expect(score.score).not.toHaveProperty('ip_address');

    await victory.getByRole('button', { name: 'Play Again' }).click();
    await expect(page.getByRole('button', { name: 'Controls', exact: true })).toBeVisible();
    await expect(page.locator('.game-hud-strip')).toBeVisible();
  });
}
