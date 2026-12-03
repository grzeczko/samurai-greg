import process from 'node:process';
import { devices, expect, test } from '@playwright/test';

test.use({ ...devices['iPhone 13'], browserName: 'webkit', viewport: { width: 390, height: 664 } });

for (const entry of ['direct', 'cinematic']) {
  test(`a short iPhone landscape viewport keeps Begin Journey tappable after ${entry} entry`, async ({ page }) => {
    test.skip(process.env.VITE_PARALLAX_INTRO !== 'true', 'Requires the production cinematic build');
    await page.addInitScript(() => {
      Element.prototype.requestFullscreen = undefined;
      Element.prototype.webkitRequestFullscreen = undefined;
    });
    await page.route('**/api/**', route => route.fulfill({ json: { scores: [], data: [] } }));
    await page.goto('/');

    if (entry === 'direct') {
      await page.getByRole('navigation', { name: 'Primary', exact: true }).getByRole('button', { name: 'Play Game' }).tap();
    } else {
      const intro = page.locator('.sg-parallax');
      await expect(intro.locator('[data-sg=loader].done')).toBeAttached({ timeout: 15000 });
      await intro.locator('[data-sg=rail] button').nth(6).tap();
      await intro.getByRole('button', { name: 'Draw Your Sword', exact: true }).tap({ timeout: 15000 });
      await intro.getByRole('button', { name: 'Begin the Quest', exact: true }).tap();
    }

    await expect(page.getByRole('heading', { name: /Rotate your device/ })).toBeVisible({ timeout: 15000 });
    await page.setViewportSize({ width: 844, height: 280 });
    const begin = page.getByRole('button', { name: 'BEGIN JOURNEY', exact: true });
    await expect(begin).toBeAttached();
    await expect.poll(() => begin.evaluate(button => {
      const rect = button.getBoundingClientRect();
      const headerBottom = document.querySelector('.portfolio-nav').getBoundingClientRect().bottom;
      const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
      return {
        largeEnough: rect.height >= 44,
        inViewport: rect.top >= headerBottom && rect.bottom <= visualViewport.height,
        receivesTouch: !!hit && button.contains(hit),
        visible: Number(getComputedStyle(button).opacity) > .99,
      };
    })).toEqual({ largeEnough: true, inViewport: true, receivesTouch: true, visible: true });

    const view = page.locator('.objective-screen__briefing');
    expect(await view.evaluate(element => element.scrollHeight > element.clientHeight)).toBe(true);
    const target = await begin.boundingBox();
    // Coordinate tap avoids Playwright scrolling a clipped control into view.
    await page.touchscreen.tap(target.x + target.width / 2, target.y + target.height / 2);
    await expect(page.getByRole('button', { name: 'Move right', exact: true })).toBeVisible();
  });
}
