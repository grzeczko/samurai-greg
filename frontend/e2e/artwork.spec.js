import { test, expect } from '@playwright/test';

const outputs = '.sg-parallax canvas[data-sg-artwork]';
const draw = (page, t, seq = 0) => page.evaluate(([t, seq]) => window.__intro.render(t, seq), [t, seq]);

test('artwork context loss restores DOM and resumes textured drawing after recovery', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Exercises Chromium WebGL context restoration');
  await page.addInitScript(() => {
    const getContext = OffscreenCanvas.prototype.getContext;
    OffscreenCanvas.prototype.getContext = function(type, ...options) {
      const result = getContext.call(this, type, ...options);
      if (type === 'webgl') window.artworkContext = result;
      return result;
    };
    const transfer = OffscreenCanvas.prototype.transferToImageBitmap;
    window.artworkPresentations = 0;
    OffscreenCanvas.prototype.transferToImageBitmap = function() {
      if (this === window.artworkContext?.canvas) window.artworkPresentations++;
      return transfer.call(this);
    };
    const upload = WebGLRenderingContext.prototype.texImage2D;
    window.artworkUploads = 0;
    WebGLRenderingContext.prototype.texImage2D = function(...args) {
      if (this === window.artworkContext) window.artworkUploads++;
      return upload.apply(this, args);
    };
  });
  await page.goto('/intro-preview');
  await page.waitForFunction(() => window.__intro?.getState().ready);
  await page.locator('.sg-parallax').evaluate(stage => stage.scrollIntoView({ behavior: 'instant' }));
  const sky = page.locator('[data-sg=set-w1] img').first();
  const contextAvailable = await page.evaluate(() => {
    const artworkContext = window.artworkContext;
    const available = typeof OffscreenCanvas !== 'undefined' && !!new OffscreenCanvas(8, 8).getContext('webgl');
    window.artworkContext = artworkContext;
    return available;
  });
  if (!contextAvailable) {
    expect(test.info().project.name).not.toBe('chromium-webgl');
    await expect(sky).toBeVisible();
    await expect(page.locator(outputs)).toHaveCount(0);
    test.info().annotations.push({ type: 'environment', description: 'Offscreen WebGL unavailable; verified automatic DOM fallback' });
    return;
  }
  await expect(sky).toHaveCSS('display', 'none');
  const uploads = await page.evaluate(() => window.artworkUploads);
  expect(uploads).toBeGreaterThan(0);
  for (const [t, seq] of [[4.2, 0], [5.2, 0], [6.4, .685], [1.4, 0]]) await draw(page, t, seq);
  expect(await page.evaluate(() => window.artworkUploads)).toBe(uploads);
  const { hidden, firstVisible } = await page.evaluate(() => {
    window.__intro.render(6.4, 1);
    const before = window.artworkPresentations;
    window.__intro.render(6.4, 1);
    const after = window.artworkPresentations;
    window.__intro.render(6.4, .84);
    return { hidden: after - before, firstVisible: window.artworkPresentations - after };
  });
  expect(hidden).toBe(0);
  expect(firstVisible).toBeGreaterThan(0);
  await draw(page, 1.4);
  await page.evaluate(() => {
    window.loss = window.artworkContext.getExtension('WEBGL_lose_context');
    window.artworkContext.canvas.addEventListener('webglcontextlost', () => { window.artworkLost = true; }, { once: true });
    window.loss.loseContext();
  });
  await page.waitForFunction(() => window.artworkLost);
  await expect(sky).toBeVisible();
  await page.waitForTimeout(250); // Chromium enforces a minimum interval after the loss event.
  await page.evaluate(() => window.loss.restoreContext());
  await expect.poll(async () => {
    await draw(page, 1.4);
    return sky.evaluate(el => el.style.display);
  }).toBe('none');
  await page.setViewportSize({ width: 1080, height: 720 });
  await draw(page, 5.7);
  await expect(page.locator('[data-sg=set-w6] canvas[data-sg-artwork]').first()).toBeVisible();
  await page.getByRole('button', { name: 'Unmount cinematic' }).click();
  await expect(page.locator(outputs)).toHaveCount(0);
});

test('DOM artwork renders when the offscreen WebGL context is unavailable', async ({ page }) => {
  await page.addInitScript(() => {
    if (!globalThis.OffscreenCanvas) return;
    const original = OffscreenCanvas.prototype.getContext;
    OffscreenCanvas.prototype.getContext = function(type, ...options) {
      return type === 'webgl' ? null : original.call(this, type, ...options);
    };
  });
  await page.goto('/intro-preview');
  await page.waitForFunction(() => window.__intro?.getState().ready);
  await draw(page, 5.7);
  await expect(page.locator('[data-sg=set-w6] img').first()).toBeVisible();
  await expect(page.locator(outputs)).toHaveCount(0);
});
