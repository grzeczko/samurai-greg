import { test, expect } from '@playwright/test';

const desktopCases = [
  [1024, 768], [1280, 720], [1366, 768], [1440, 900], [1536, 864],
  [1920, 1080], [2560, 1440], [3440, 1440], [3840, 2160],
  // Effective CSS viewports and effective DPR for zoom/display scaling.
  [1024, 768, 1.25, 1, 15],
  [1366, 768, 1.25, 1.25, 15],
  [1366, 768, 1.5, 1],
  [1366, 768, 2, 1],
  [1920, 1080, 2, 1],
  [1024, 768, 2, 1],
];

test('desktop opening copy stays clear of the Samurai at effective desktop sizes and DPRs', async ({ baseURL, browser, isMobile }) => {
  test.skip(isMobile, 'Desktop viewport and pointer coverage');
  test.setTimeout(90000);
  for (const [width, height, zoom = 1, scale = 1, scrollbar = 0] of desktopCases) {
    const label = `${width}×${height}, zoom ${zoom}, display scale ${scale}`;
    await test.step(label, async () => {
      const viewport = { width: Math.floor(width / zoom) - scrollbar, height: Math.floor(height / zoom) };
      const page = await browser.newPage({ viewport, deviceScaleFactor: zoom * scale });
      try {
        await page.goto(baseURL);
        await expect(page.locator('[data-sg=loader]')).toHaveClass('done');
        await page.evaluate(() => document.fonts.ready);
        const opening = page.locator('.portfolio-opening');
        await expect(opening.getByRole('link')).toHaveCount(5);
        const geometry = await opening.evaluate(element => {
          // The DOM image can be hidden after WebGL takeover. Its manifest
          // percentages still describe the painting inside the transformed piece.
          const art = document.querySelector('img[src*="char_26_samurai_body"]');
          const piece = art.parentElement.getBoundingClientRect();
          const characterLeft = piece.left + piece.width * parseFloat(art.style.left) / 100;
          const lines = [...element.querySelectorAll('p, h1, a')].flatMap(node => {
            const range = document.createRange();
            range.selectNodeContents(node);
            return [...range.getClientRects()];
          });
          return {
            position: getComputedStyle(element).position,
            textLeft: Math.min(...lines.map(line => line.left)),
            textRight: Math.max(...lines.map(line => line.right)),
            textBottom: Math.max(...lines.map(line => line.bottom)),
            stageTop: document.querySelector('[data-sg=stage]').getBoundingClientRect().top,
            stageBottom: document.querySelector('[data-sg=stage]').getBoundingClientRect().bottom,
            characterLeft,
            documentWidth: document.documentElement.scrollWidth,
            viewportWidth: document.documentElement.clientWidth,
          };
        });
        const compact = viewport.width < 800 || viewport.height <= 560 || viewport.width / viewport.height < 1.25;
        expect(geometry.documentWidth).toBe(geometry.viewportWidth);
        expect(geometry.textLeft).toBeGreaterThan(0);
        expect(geometry.textRight).toBeLessThan(geometry.viewportWidth);
        if (compact) {
          expect(geometry.position).toBe('static');
          expect(geometry.textBottom).toBeLessThan(geometry.stageTop);
        } else {
          expect(geometry.position).toBe('absolute');
          expect(geometry.characterLeft - geometry.textRight).toBeGreaterThan(16);
          expect(geometry.textBottom).toBeLessThan(geometry.stageBottom);
        }
      } finally {
        await page.close();
      }
    });
  }
});

test('touch phone keeps the opening overlay in portrait and landscape', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Touch phone layout');
  await page.goto('/');
  const opening = page.locator('.portfolio-opening');
  await expect(opening).toHaveCSS('position', 'absolute');
  await expect(opening.getByRole('link', { name: 'LinkedIn' })).toBeVisible();
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(opening).toHaveCSS('position', 'absolute');
  await expect(opening.locator('.portfolio-identity')).toHaveCSS('position', 'absolute');
  await expect(opening.getByRole('link', { name: 'LinkedIn' })).toBeVisible();
});
