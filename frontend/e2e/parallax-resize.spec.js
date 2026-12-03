import { test, expect } from '@playwright/test';
import { observeExperiences, mockGameApi } from './helpers/experience.js';

async function open(page, { progressive = false } = {}) {
  await observeExperiences(page);
  await mockGameApi(page);
  await page.goto('/');
  await page.waitForFunction(() => window.__testIntro?.getState().ready);
  if (!progressive) await page.waitForFunction(() => [...document.querySelectorAll('.sg-parallax img')].every(img => img.complete && img.naturalWidth));
}

async function watchCanvas(page) {
  await page.evaluate(() => {
    window.__canvasWrites = [];
    for (const prop of ['width', 'height']) {
      const descriptor = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, prop);
      Object.defineProperty(HTMLCanvasElement.prototype, prop, {
        ...descriptor,
        set(value) {
          window.__canvasWrites.push({ prop, before: this[prop], after: Number(value) });
          descriptor.set.call(this, value);
        },
      });
    }
  });
}

// These assert application continuity. Hardware Chrome trace/filmstrip review is
// also required: a correct DOM cannot establish that raster tiles were presented.
test('resize defers canvas allocation until rendering and ignores duplicate viewport signals', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Fixed desktop viewport resizing; mobile continuity is covered separately');
  await open(page);
  await page.evaluate(() => window.__testIntro.render(1.15));
  await watchCanvas(page);
  await page.setViewportSize({ width: 1280, height: 820 });
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  expect(await page.evaluate(() => window.__canvasWrites)).toEqual([]);
  await page.evaluate(() => window.__testIntro.resume());
  await expect.poll(() => page.locator('[data-sg=particles]').evaluate(c => c.width)).toBe(await page.locator('.sg-parallax').evaluate(el => Math.round(el.clientWidth * Math.min(devicePixelRatio, 2))));
  await page.evaluate(() => {
    window.__canvasWrites = [];
    window.dispatchEvent(new Event('resize'));
    document.dispatchEvent(new Event('fullscreenchange'));
    window.visualViewport?.dispatchEvent(new Event('resize'));
  });
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  expect(await page.evaluate(() => window.__canvasWrites.filter(w => w.before === w.after))).toEqual([]);
  expect(await page.evaluate(() => window.__testIntro.getState().loops)).toBe(1);
  await expect(page.locator('#phaser-container canvas')).toHaveCount(0);
});

test('resizing during forward and reverse transitions preserves environments and finale', async ({ page, isMobile }) => {
  test.setTimeout(90000);
  await open(page, { progressive: isMobile });
  const sizes = isMobile ? [{ width: 390, height: 844 }, { width: 844, height: 390 }]
    : [{ width: 1024, height: 768 }, { width: 1440, height: 900 }];
  for (const [index, t] of [0.55, 1.15, 2.75, 1.15, 0.55, 3.72, 4.15, 4.6, 5.15, 5.75, 5.15, 4.15, 6.15].entries()) {
    await page.setViewportSize(sizes[index % 2]);
    if (isMobile) {
      // A Balanced scene prepares only the current artwork. Let its existing
      // animation loop draw the requested position before asserting the frame.
      await page.evaluate(t => window.__testIntro.setProgress(t), t);
      await page.waitForFunction(t => document.querySelector('[data-sg=progress] i').style.transform
        === `scaleX(${(t / 6.3).toFixed(4)})`, t);
    } else {
      await page.evaluate(async t => {
        await new Promise(resolve => requestAnimationFrame(resolve));
        window.__testIntro.render(t);
      }, t);
    }
    const scene = await page.evaluate(isMobile => {
      const root = document.querySelector('.sg-parallax');
      return {
        weight: ['w1', 'w5', 'w6'].reduce((total, set) => {
          const el = root.querySelector(`[data-sg=set-${set}]`);
          const opacity = Number(el.style.opacity);
          if (opacity > .001 && (el.style.visibility === 'hidden' || el.style.display === 'none')) throw new Error(`Missing environment ${set}`);
          return total + opacity;
        }, 0),
        canvas: root.querySelector('[data-sg=particles]').width,
        expected: Math.round(root.clientWidth * (isMobile ? 1 : Math.min(devicePixelRatio, 2))),
      };
    }, isMobile);
    expect(scene.weight).toBeGreaterThanOrEqual(.999);
    expect(scene.canvas).toBe(scene.expected);
  }
  await page.evaluate(isMobile => {
    if (isMobile) window.__testIntro.setProgress(6.4);
    else window.__testIntro.render(6.4, 1);
  }, isMobile);
  await expect(page.locator('.sg-parallax').getByRole('button', { name: 'Begin the Quest', exact: true })).toBeVisible({ timeout: 20000 });
});

test('Fullscreen API entry and exit keep the cinematic renderer active', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Physical mobile fullscreen requires device verification');
  await open(page);
  test.skip(!await page.evaluate(() => document.fullscreenEnabled), 'Browser does not support element fullscreen');
  await page.evaluate(() => {
    window.__testIntro.setProgress(1.1);
    const button = document.createElement('button');
    button.textContent = 'Test fullscreen';
    button.style = 'position:fixed;top:0;left:0;z-index:10000';
    button.onclick = () => document.documentElement.requestFullscreen().catch(error => { window.__fullscreenError = error.message; });
    document.body.appendChild(button);
  });
  await page.bringToFront();
  await page.getByRole('button', { name: 'Test fullscreen', exact: true }).click();
  await page.waitForFunction(() => !!document.fullscreenElement || window.__fullscreenError);
  const denied = await page.evaluate(() => window.__fullscreenError);
  test.skip(!!denied, `Browser denied the Fullscreen API request: ${denied}`);
  await page.mouse.move(500, 400);
  await page.mouse.wheel(0, 120);
  await expect.poll(() => page.evaluate(() => window.__testIntro.getState().progress)).toBeGreaterThan(1.1);
  for (const [chapter, t] of [.55, 1.45, 2.75, 3.72, 4.6, 5.75, 6.15].entries()) {
    await page.evaluate(t => window.__testIntro.setProgress(t), t);
    await expect.poll(() => page.evaluate(() => window.__testIntro.getState().chapter)).toBe(chapter);
    expect(await page.evaluate(() => !!document.fullscreenElement)).toBe(true);
  }
  await page.evaluate(() => document.exitFullscreen());
  await page.waitForFunction(() => !document.fullscreenElement);
  await expect.poll(() => page.evaluate(() => window.__testIntro.getState().loops)).toBe(1);
  await expect(page.locator('#phaser-container canvas')).toHaveCount(0);
});

test('DPR changes resize backing stores without restarting the scene', async ({ page, browserName, isMobile }) => {
  test.skip(browserName !== 'chromium' || isMobile, 'CDP device metrics are Chromium desktop only');
  await open(page);
  await page.evaluate(() => { window.__testIntro.setProgress(2.4); window.__testIntro.resume(); });
  const cdp = await page.context().newCDPSession(page);
  const viewport = page.viewportSize();
  for (const dpr of [1, 2, 3, 1]) {
    await cdp.send('Emulation.setDeviceMetricsOverride', { ...viewport, deviceScaleFactor: dpr, mobile: false });
    await expect.poll(() => page.locator('.sg-parallax').evaluate((el, dpr) => {
      return el.querySelector('[data-sg=particles]').width === Math.round(el.clientWidth * Math.min(dpr, 2));
    }, dpr)).toBe(true);
    const state = await page.evaluate(() => window.__testIntro.getState());
    expect(state.progress).toBe(2.4);
    expect(state.loops).toBe(1);
  }
  await cdp.send('Emulation.clearDeviceMetricsOverride');
});
