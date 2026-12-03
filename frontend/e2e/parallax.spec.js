import { test, expect } from '@playwright/test';
const state = page => page.evaluate(() => window.__intro.getState());
async function open(page) {
  await page.route('**/api/**', route => route.fulfill({ json: { data: [], high_scores: [] } }));
  await page.goto('/intro-preview');
  await page.waitForFunction(() => window.__intro?.getState().ready);
  await page.locator('.sg-parallax').evaluate(el => window.scrollTo(0, el.offsetTop));
  await expect.poll(async () => (await state(page)).running).toBe(true);
}
async function render(page, t, seq = 0) { await page.evaluate(([t, seq]) => window.__intro.render(t, seq), [t, seq]); }

test('seven chapters, finale, replay, and assets', async ({ page }) => {
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  await open(page);
  for (const [i, t] of [.55, 1.45, 2.75, 3.72, 4.6, 5.75, 6.15].entries()) {
    await render(page, t); await expect(page.locator('.sg-parallax .chapter').nth(i)).toHaveClass(/on/);
  }
  await page.waitForFunction(() => [...document.querySelectorAll('.sg-parallax img')].every(img => img.complete && img.naturalWidth));
  await render(page, 6.4, 1); await expect(page.getByRole('button', { name: 'Begin the Quest' })).toBeVisible();
  await page.getByRole('button', { name: 'Replay the story' }).click();
  await page.evaluate(() => window.__intro.resume()); await expect.poll(async () => (await state(page)).progress).toBe(0);
  expect(errors).toEqual([]);
});

test('mouse-wheel reversal and native boundaries', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Desktop wheel semantics'); await open(page);
  await page.mouse.move(800, 400);
  await page.mouse.wheel(0, 120);
  await expect.poll(async () => (await state(page)).target).toBe(.55);
  await expect.poll(async () => (await state(page)).progress).toBe(.55);
  await page.mouse.wheel(0, -120);
  await expect.poll(async () => (await state(page)).progress).toBe(0);
  const y = await page.evaluate(() => scrollY);
  await page.mouse.wheel(0, -350);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeLessThan(y);
  await page.locator('.sg-parallax').evaluate(el => window.scrollTo(0, el.offsetTop));
  await render(page, 6.4, 1);
  await page.mouse.wheel(0, 400);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(y);
});

test('chapter rail, keyboard, scrollbar, escape, and Play Game', async ({ page, isMobile }) => {
  await open(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.locator('[data-sg=rail] button').nth(3).click();
  await expect.poll(async () => (await state(page)).progress).toBe(3.72);
  if (!isMobile) {
    await page.locator('.sg-parallax').focus(); await page.keyboard.press('ArrowUp');
    await expect.poll(async () => (await state(page)).progress).toBe(2.81);
    const bar = await page.locator('[data-sg=scrollbar]').boundingBox();
    await page.mouse.move(bar.x + 8, bar.y + 200); await page.mouse.down(); await page.mouse.move(bar.x + 8, bar.y + 500, { steps: 8 });
    await page.mouse.up();
    await expect.poll(async () => (await state(page)).progress).toBeGreaterThan(3);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('heading', { name: 'After the cinematic' })).toBeInViewport();
  }
  await page.locator('.sg-parallax').scrollIntoViewIfNeeded();
  await page.getByRole('button', { name: 'Play Game' }).click();
  await expect(page.getByRole('heading', { name: 'After the cinematic' })).toBeInViewport();
});

test('touch capture and release leave native gestures available', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Touch device'); await open(page); await page.emulateMedia({ reducedMotion: 'reduce' });
  // WebKit automation has no native swipe API. Dispatch cancelable touch events and
  // assert whether the browser would receive or consume each boundary gesture.
  const swipe = async (start, end) => page.locator('.sg-parallax').evaluate((el, [start, end]) => {
    const touch = y => ({ identifier: 1, target: el, clientX: 160, clientY: y });
    const event = (name, touches, changedTouches = []) => {
      const result = new Event(name, { bubbles: true, cancelable: true });
      Object.defineProperties(result, { touches: { value: touches }, changedTouches: { value: changedTouches } });
      return result;
    };
    el.dispatchEvent(event('touchstart', [touch(start)]));
    const move = event('touchmove', [touch(end)]);
    el.dispatchEvent(move); el.dispatchEvent(event('touchend', [], [touch(end)]));
    return move.defaultPrevented;
  }, [start, end]);
  expect(await swipe(300, 500)).toBe(false);
  expect(await swipe(500, 200)).toBe(true);
  await expect.poll(async () => (await state(page)).progress).toBe(.55);
  await render(page, 6.4, 1); expect(await swipe(500, 200)).toBe(false);
});

test('StrictMode, pause, offscreen suspension, live reduced motion and repeated mounts', async ({ page }) => {
  await open(page);
  await page.evaluate(() => { window.__intro.pause(); window.__intro.pause(); });
  expect((await state(page)).loops).toBe(0);
  await page.evaluate(() => { window.__intro.resume(); window.__intro.resume(); });
  expect((await state(page)).loops).toBe(1);
  await page.emulateMedia({ reducedMotion: 'reduce' }); await expect.poll(async () => (await state(page)).reducedMotion).toBe(true);
  await page.emulateMedia({ reducedMotion: 'no-preference' }); await expect.poll(async () => (await state(page)).reducedMotion).toBe(false);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect.poll(async () => (await state(page)).running).toBe(false);
  for (let i = 0; i < 5; i++) {
    await page.getByRole('button', { name: 'Unmount cinematic' }).click();
    await expect(page.locator('.sg-parallax')).toHaveCount(0);
    await page.getByRole('button', { name: 'Mount cinematic' }).click();
    await page.waitForFunction(() => window.__intro?.getState().ready);
    await expect(page.locator('.sg-parallax')).toHaveCount(1);
    await expect(page.locator('.sg-skip')).toHaveCount(1);
  }
  await page.getByRole('link', { name: 'Home', exact: true }).click(); await expect(page.locator('.sg-parallax')).toHaveCount(0);
});

test('asset failure leaves Play Game available and loader completes', async ({ page }) => {
  await page.route('**/parallax/assets/char_27_cloak_frame_02.webp', route => route.abort());
  await open(page); await expect(page.getByLabel('Asset errors')).not.toHaveText('Asset errors: 0');
  await page.getByRole('button', { name: 'Play Game' }).click();
  await expect(page.getByRole('heading', { name: 'After the cinematic' })).toBeInViewport();
});

test('existing home, resume, contact, and gameplay routes', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Game has a separate mobile orientation flow');
  await page.route('**/api/**', route => route.fulfill({ json: { data: [] } }));
  for (const route of ['/home', '/resume', '/contact', '/']) {
    await page.goto(route); await expect(page.locator('body')).not.toBeEmpty();
    await expect(page.locator('.sg-parallax')).toHaveCount(route === '/' ? 1 : 0);
    if (route === '/contact') { await expect(page.locator('form')).toBeVisible(); }
    if (route === '/') {
      await expect(page.locator('#phaser-container canvas')).toHaveCount(0);
      await page.getByRole('navigation', { name: 'Primary', exact: true }).getByRole('button', { name: 'Play Game', exact: true }).click();
      await expect(page.locator('#phaser-container canvas')).toBeVisible();
    }
  }
});

test('context loss recovers and no-WebGL uses the canvas cloak fallback', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium-webgl', 'Controlled context loss is available in Chromium automation');
  await page.addInitScript(() => {
    const live = new Set();
    for (const type of ['Shader', 'Program', 'Buffer', 'Texture']) {
      const prototype = WebGLRenderingContext.prototype;
      const create = prototype[`create${type}`], remove = prototype[`delete${type}`];
      prototype[`create${type}`] = function (...args) { const object = create.apply(this, args); if (object) live.add(object); return object; };
      prototype[`delete${type}`] = function (object) { live.delete(object); return remove.call(this, object); };
    }
    window.__glResources = () => live.size;
  });
  await open(page);
  await page.evaluate(() => window.__intro.pause());
  await page.evaluate(() => {
    const canvas = document.querySelector('.cloak-gl');
    const gl = canvas.getContext('webgl'); const extension = gl.getExtension('WEBGL_lose_context');
    canvas.addEventListener('webglcontextlost', () => {
      setTimeout(() => extension.restoreContext(), 250);
    }, { once: true });
    canvas.addEventListener('webglcontextrestored', () => { window.__cloakRestored = true; }, { once: true });
    extension.loseContext();
  });
  await page.waitForFunction(() => window.__cloakRestored);
  await expect.poll(() => page.locator('.sg-skip').count(), { timeout: 20000 }).toBe(1);
  await expect.poll(async () => (await state(page)).destroyed).toBe(false);
  await page.waitForFunction(() => window.__intro.getState().ready && document.querySelector('.cloak-gl')?.style.visibility !== 'hidden');
  await page.waitForTimeout(150);
  expect((await state(page)).running).toBe(false);
  await page.getByRole('button', { name: 'Unmount cinematic' }).click();
  expect(await page.evaluate(() => window.__glResources())).toBe(0);
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) { return type.includes('webgl') ? null : original.call(this, type, ...args); };
  });
  await page.reload(); await page.waitForFunction(() => window.__intro?.getState().ready);
  await page.locator('.sg-parallax').evaluate(stage => stage.scrollIntoView({ behavior: 'instant' }));
  await expect(page.locator('.cloak-gl')).toHaveCount(0);
  await expect(page.locator('.cloak-fallback')).toHaveCSS('visibility', 'visible');
});

test('destroy cancels frames, observers, image callbacks and listeners across StrictMode cycles', async ({ page }) => {
  await page.addInitScript(() => {
    const frames = new Set(), observers = new Set(), images = [], listeners = [];
    const raf = requestAnimationFrame, cancel = cancelAnimationFrame;
    window.requestAnimationFrame = callback => { const id = raf(time => { frames.delete(id); callback(time); }); frames.add(id); return id; };
    window.cancelAnimationFrame = id => { frames.delete(id); cancel(id); };
    for (const name of ['ResizeObserver', 'IntersectionObserver']) {
      const Original = window[name];
      window[name] = class extends Original { constructor(fn) { super(fn); observers.add(this); } disconnect() { observers.delete(this); super.disconnect(); } };
    }
    const OriginalImage = window.Image;
    window.Image = class extends OriginalImage { constructor(...args) { super(...args); images.push(this); } };
    const add = EventTarget.prototype.addEventListener, remove = EventTarget.prototype.removeEventListener;
    EventTarget.prototype.addEventListener = function (name, fn, config) {
      if (this instanceof Element && (this.matches('.sg-parallax') || this.closest('.sg-parallax')) || name === 'visibilitychange' || this instanceof MediaQueryList) listeners.push({ target: this, name, fn, config });
      return add.call(this, name, fn, config);
    };
    EventTarget.prototype.removeEventListener = function (name, fn, config) {
      const index = listeners.findIndex(item => item.target === this && item.name === name && item.fn === fn);
      if (index >= 0) listeners.splice(index, 1);
      return remove.call(this, name, fn, config);
    };
    window.__resources = () => ({ frames: frames.size, observers: observers.size, imageCallbacks: images.filter(img => (img.src.includes('/parallax/') || img.dataset.sgOwned) && (img.onload || img.onerror)).length, listeners: listeners.length });
  });
  await open(page);
  for (let i = 0; i < 3; i++) {
    await page.evaluate(() => { window.__savedEngine = window.__intro; });
    await page.getByRole('button', { name: 'Unmount cinematic' }).click();
    await page.evaluate(() => { window.__savedEngine.destroy(); window.__savedEngine.pause(); window.__savedEngine.resume(); });
    await expect.poll(() => page.evaluate(() => window.__resources())).toEqual({ frames: 0, observers: 0, imageCallbacks: 0, listeners: 0 });
    await page.getByRole('button', { name: 'Mount cinematic' }).click();
    await page.waitForFunction(() => window.__intro?.getState().ready);
  }
});

test('katana runs on its own clock and reverse scrolling rewinds it', async ({ page }) => {
  await open(page);
  await page.evaluate(() => { window.__intro.setProgress(6.4); window.__intro.resume(); });
  await expect.poll(async () => (await state(page)).completed, { timeout: 20000 }).toBe(true);
  await page.evaluate(() => window.__intro.setProgress(5.75));
  await expect.poll(async () => (await state(page)).sequence, { timeout: 20000 }).toBe(0);
});

test('visibility, resize, zoom, and unrelated form controls remain isolated', async ({ page }) => {
  await open(page);
  const overflow = await page.evaluate(() => [getComputedStyle(document.body).overflow, getComputedStyle(document.documentElement).overflow, history.scrollRestoration]);
  const consumedZoom = await page.locator('.sg-parallax').evaluate(el => {
    const event = new WheelEvent('wheel', { deltaY: 100, ctrlKey: true, bubbles: true, cancelable: true }); el.dispatchEvent(event); return event.defaultPrevented;
  });
  expect(consumedZoom).toBe(false);
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: true }); document.dispatchEvent(new Event('visibilitychange')); });
  expect((await state(page)).running).toBe(false);
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: false }); document.dispatchEvent(new Event('visibilitychange')); });
  await expect.poll(async () => (await state(page)).running).toBe(true);
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.getByPlaceholder('Type here').fill('Arrow keys belong to this field');
  await page.getByPlaceholder('Type here').press('Home');
  expect((await state(page)).progress).toBe(0);
  await page.getByRole('button', { name: 'Unmount cinematic' }).click();
  expect(await page.evaluate(() => [getComputedStyle(document.body).overflow, getComputedStyle(document.documentElement).overflow, history.scrollRestoration])).toEqual(overflow);
});

test('entering from surrounding content captures an intended gesture despite native overshoot', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Desktop wheel entry'); await open(page);
  await page.evaluate(() => window.scrollTo(0, 180));
  await page.mouse.move(800, 600); await page.mouse.wheel(0, 160);
  await expect.poll(async () => (await state(page)).progress).toBeGreaterThan(0);
  await expect.poll(() => page.locator('.sg-parallax').evaluate(el => Math.abs(el.getBoundingClientRect().top))).toBeLessThan(2);
});

test('lazy asset failure reports the missing image and keeps hand-off available', async ({ page }) => {
  await page.route('**/parallax/assets/s6_06_temple_gate_stairs.webp', route => route.abort());
  await open(page); await render(page, 5.75);
  await expect(page.getByLabel('Asset errors')).not.toHaveText('Asset errors: 0');
  await page.locator('.sg-parallax').getByRole('button', { name: 'Play Game', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'After the cinematic' })).toBeInViewport();
});
