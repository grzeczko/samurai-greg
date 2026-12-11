import { writeFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { beginQuest, observeExperiences, replayPhase } from './helpers/experience.js';

const viewports = [
  [844, 390], [844, 280], [932, 430], [667, 375],
  [390, 844], [430, 932], [375, 667],
];

test.beforeEach(({ isMobile }) => {
  test.skip(!isMobile, 'Mobile Safari presentation');
});

async function openVictory(page, { width, height, unranked = false, failSubmission = false, extraShort = false }) {
  const landscape = width > height;
  await page.setViewportSize(landscape ? { width, height } : { width: height, height: width });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await observeExperiences(page);
  const saved = { id: 42, rank: 1, player_name: 'QA Warrior', completion_time_ms: 65000, completion_time_display: '01:05.00' };
  let hasSaved = false;
  let attempts = 0;
  await page.route('**/api/**', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path.endsWith('/high-scores') && request.method() === 'GET') {
      return route.fulfill({ json: { scores: hasSaved ? [saved] : [], qualification_limit: 25 } });
    }
    if (path.endsWith('/high-scores') && request.method() === 'POST') {
      attempts++;
      if (failSubmission && attempts === 1) {
        return route.fulfill({ status: 503, json: { success: false, message: 'Temporary submission outage.' } });
      }
      hasSaved = true;
      return route.fulfill({ json: { accepted: true, rank: 1, score: saved } });
    }
    return route.fulfill({ json: { success: true, session_id: 'local-test-session', submission_token: 'local-test-token' } });
  });
  await page.goto(unranked ? '/?questDiagnostics=1' : '/');
  await beginQuest(page);
  if (!landscape) await page.setViewportSize({ width, height });
  // Emulated WebKit has no hardware notch. Supply representative inset
  // values to the same CSS variables that read env() on the device.
  await page.addStyleTag({ content: `
    .victory[data-mobile-victory] {
      --victory-safe-left: ${landscape ? 44 : 0}px;
      --victory-safe-right: ${landscape ? 44 : 0}px;
      --victory-safe-top: ${extraShort ? 42 : landscape ? 0 : 47}px;
      --victory-safe-bottom: ${extraShort ? 56 : landscape ? 21 : 34}px;
    }` });
  if (extraShort) {
    await page.addStyleTag({ content: '.game-phase-complete[data-game-fullscreen] { --game-visible-height: 245px; }' });
  }
  await page.evaluate(() => {
    // Accelerate the quest by invoking the end-of-level handlers; the
    // victory component, presentation, and registration are integrated.
    const scene = window.__testGame.scene.keys.Level1;
    scene.codexesCollected = scene.levelPowerups.length;
    scene.onBossDefeated();
    scene.openPortal();
    scene.onPortalEntered();
  });
  const victory = page.getByRole('region', { name: 'The Golden Résumé Reclaimed' });
  await expect(victory).toHaveAttribute('data-mobile-victory', 'true');
  await page.evaluate(() => document.fonts.ready);
  if (!unranked) await expect(victory.locator('.victory-form')).toBeAttached();
  return victory;
}

async function measure(victory) {
  return victory.evaluate(screen => {
    const rect = element => {
      const { top, right, bottom, left, width, height } = element.getBoundingClientRect();
      return { top, right, bottom, left, width, height };
    };
    const frame = rect(screen);
    const style = getComputedStyle(screen);
    const inset = side => parseFloat(style.getPropertyValue('--victory-safe-' + side));
    const viewport = window.visualViewport;
    const visible = {
      top: Math.max(frame.top, viewport.offsetTop + inset('top')),
      right: Math.min(frame.right, viewport.offsetLeft + viewport.width - inset('right')),
      bottom: Math.min(frame.bottom, viewport.offsetTop + viewport.height) - inset('bottom'),
      left: Math.max(frame.left, viewport.offsetLeft + inset('left')),
    };
    const selectors = {
      heading: '#quest-victory-title', stats: '.victory-stats', registration: '#victory-hof-title',
      name: 'input[autocomplete="name"]', location: 'input[autocomplete="address-level2"]',
      privacy: '.victory-privacy', submit: '.victory-form button[type="submit"]', shortcut: '.victory-register-shortcut',
    };
    const controls = Object.fromEntries(Object.entries(selectors).map(([key, selector]) => {
      const element = screen.querySelector(selector);
      if (!element) return [key, null];
      const bounds = rect(element);
      const hit = document.elementFromPoint((bounds.left + bounds.right) / 2, (bounds.top + bounds.bottom) / 2);
      return [key, {
        ...bounds,
        fits: bounds.width > 0 && bounds.height > 0 && bounds.top >= visible.top - .75
          && bounds.bottom <= visible.bottom + .75 && bounds.left >= visible.left - .75 && bounds.right <= visible.right + .75,
        hittable: element.contains(hit),
      }];
    }));
    return {
      frame, visible, controls, fullscreen: !!screen.closest('[data-game-fullscreen]'),
      scrollTop: screen.scrollTop, inputFocused: document.activeElement.matches('input'),
    };
  });
}

for (const [width, height] of viewports) {
  test(`initial mobile victory at ${width} × ${height}`, async ({ page }, testInfo) => {
    const victory = await openVictory(page, { width, height });
    const result = await measure(victory);
    await writeFile(testInfo.outputPath('initial-visibility.json'), JSON.stringify(result, null, 2));
    await page.screenshot({ path: testInfo.outputPath('initial-victory.png') });
    expect(result.scrollTop).toBe(0);
    expect(result.inputFocused).toBe(false);
    expect(result.fullscreen).toBe(width > height);
    for (const [key, bounds] of Object.entries(result.controls)) {
      if (key === 'shortcut') continue;
      expect.soft(bounds.fits, `${key} must fit inside the safe visible frame`).toBe(true);
      expect.soft(bounds.hittable, `${key} must be in front of other UI`).toBe(true);
    }
    expect(result.controls.shortcut).toBeNull();
    if (width > height) expect(result.controls.registration.left).toBeGreaterThan(result.controls.heading.right);
    else expect(result.controls.registration.top).toBeGreaterThan(result.controls.stats.bottom);
  });
}

test('short game frame exposes a shortcut without focusing an input', async ({ page }, testInfo) => {
  const victory = await openVictory(page, { width: 844, height: 280, extraShort: true });
  const shortcut = victory.getByRole('button', { name: 'Record My Run' }).and(victory.locator('.victory-register-shortcut'));
  await expect(shortcut).toBeVisible();
  const result = await measure(victory);
  await writeFile(testInfo.outputPath('initial-visibility.json'), JSON.stringify(result, null, 2));
  await page.screenshot({ path: testInfo.outputPath('initial-victory.png') });
  expect(result.scrollTop).toBe(0);
  expect(result.inputFocused).toBe(false);
  expect(result.controls.submit.fits).toBe(false);
  expect(result.controls.shortcut).toMatchObject({ fits: true, hittable: true });
  const bounds = result.controls.shortcut;
  await page.touchscreen.tap((bounds.left + bounds.right) / 2, (bounds.top + bounds.bottom) / 2);
  await expect(victory.getByRole('heading', { name: 'Claim Your Place in History' })).toBeFocused();
  await expect.poll(async () => (await measure(victory)).scrollTop).toBeGreaterThan(0);
  expect((await measure(victory)).inputFocused).toBe(false);
  expect((await measure(victory)).controls.name.fits).toBe(true);
});

test('submission error keeps the form available and retry shows only recorded results', async ({ page }, testInfo) => {
  const victory = await openVictory(page, { width: 844, height: 390, failSubmission: true });
  await victory.getByLabel('Display name').fill('QA Warrior');
  await victory.getByLabel('Location').fill('Local Test');
  const submit = victory.locator('.victory-form button[type="submit"]');
  await submit.click();
  await expect(victory.getByRole('alert')).toHaveText('Temporary submission outage.');
  const errorState = await measure(victory);
  expect(errorState.scrollTop).toBe(0);
  for (const key of ['name', 'location', 'privacy', 'submit']) {
    expect(errorState.controls[key]).toMatchObject({ fits: true, hittable: true });
  }
  await page.screenshot({ path: testInfo.outputPath('submission-error.png') });
  await expect(victory.getByLabel('Display name')).toHaveValue('QA Warrior');
  await expect(victory.getByLabel('Location')).toHaveValue('Local Test');
  await submit.click();
  await expect(victory.getByText('Your legend has been recorded.')).toBeVisible();
  const board = victory.getByRole('list', { name: 'Samurai Greg Hall of Fame top times' });
  await expect(board).toHaveCount(1);
  await expect(board.locator('[data-run-id="42"]')).toHaveCount(1);
  await expect(victory.getByRole('button', { name: 'Record My Run' })).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath('recorded.png') });
  await victory.getByRole('button', { name: 'Play Again' }).click();
  await expect(page.locator('.' + replayPhase)).toHaveAttribute('data-game-fullscreen', 'true');
});

test('unranked victory has no registration form or shortcut', async ({ page }, testInfo) => {
  const victory = await openVictory(page, { width: 844, height: 390, unranked: true });
  await expect(victory.getByText('Diagnostic runs are unranked.')).toBeVisible();
  await expect(victory.getByRole('button', { name: 'Record My Run' })).toHaveCount(0);
  expect((await measure(victory)).scrollTop).toBe(0);
  await page.screenshot({ path: testInfo.outputPath('unranked.png') });
});
