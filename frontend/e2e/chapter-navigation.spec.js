import { expect, test } from '@playwright/test';
import { observeExperiences, primaryDestination } from './helpers/experience.js';

const story = page => page.locator('.sg-parallax');
const rail = page => page.getByRole('navigation', { name: 'Story chapters' });
const previous = page => page.getByRole('button', { name: 'Previous chapter' });
const next = page => page.getByRole('button', { name: 'Next chapter' });
const label = page => story(page).locator('[data-sg=chapter-label]');
const currentChapter = page => rail(page).locator('[aria-current=step]');
const state = page => page.evaluate(() => (window.__testIntro ?? window.__intro).getState());

async function alignStage(page) {
  await story(page).evaluate(el => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
  await expect(story(page).locator('[data-sg=loader]')).toHaveClass('done');
}

async function open(page, url = '/') {
  if (url === '/') await observeExperiences(page);
  await page.goto(url);
  await alignStage(page);
}

async function settled(page, chapter) {
  await expect.poll(async () => {
    const { chapter, targetChapter, transitioning } = await state(page);
    return { chapter, targetChapter, transitioning };
  }, { timeout: 12000 }).toEqual({ chapter, targetChapter: chapter, transitioning: false });
}

async function expectPrologue(page) {
  await expect(label(page)).toHaveText('Prologue');
  await expect(previous(page)).toBeDisabled();
  await expect(next(page)).toBeEnabled();
  await expect(currentChapter(page)).toHaveCount(0);
  await expect(page.locator('.portfolio-progress i')).toHaveCSS('transform', 'matrix(0, 0, 0, 1, 0, 0)');
}

for (const landscape of [false, true]) {
  test(`Prologue, Chapter I, replay and browser restoration${landscape ? ' in mobile landscape' : ''}`, async ({ page, isMobile }) => {
    test.skip(landscape && !isMobile, 'Landscape phone viewport');
    if (landscape) {
      const { width, height } = page.viewportSize();
      await page.setViewportSize({ width: height, height: width });
    }
    const press = button => isMobile ? button.tap() : button.click();
    await open(page);
    await expectPrologue(page);
    await expect(rail(page).getByRole('button')).toHaveCount(7);
    await press(next(page));
    await settled(page, 0);
    await expect(label(page)).toHaveText('I · The Beginning');
    await expect(previous(page)).toBeEnabled();
    await expect(currentChapter(page)).toHaveAccessibleName('The Beginning');
    await press(previous(page));
    await expectPrologue(page);
    await expect.poll(async () => (await state(page)).progress).toBe(0);

    await press(rail(page).getByRole('button', { name: 'Darkness Falls' }));
    await settled(page, 3);
    const expectChapterFour = async () => {
      await expect(label(page)).toHaveText('IV · Darkness Falls');
      await expect(currentChapter(page)).toHaveAccessibleName('Darkness Falls');
      await expect(page.locator('.portfolio-progress i')).toHaveCSS('transform', 'matrix(0.5905, 0, 0, 1, 0, 0)');
    };
    await expectChapterFour();
    await page.reload();
    await alignStage(page);
    await expectChapterFour();
    await press(await primaryDestination(page, 'Résumé'));
    await expect(page).toHaveURL(/\/resume$/);
    await page.goBack();
    await alignStage(page);
    await expectChapterFour();
    await press(page.getByRole('link', { name: 'Samurai Greg, return to the beginning' }));
    await alignStage(page);
    await expectPrologue(page);
    await page.reload();
    await alignStage(page);
    await expectPrologue(page);
  });
}

test('Previous, Next, and rail stay synchronized through all chapters and the finale', async ({ page, isMobile }) => {
  test.setTimeout(90000);
  await open(page);
  const controls = rail(page).getByRole('button');
  const press = button => isMobile ? button.tap() : button.click();
  await expectPrologue(page);
  const numerals = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
  for (let index = 0; index < 7; index++) {
    await press(next(page));
    await settled(page, index);
    await expect(controls.nth(index)).toHaveAttribute('aria-current', 'step');
    const chapter = story(page).locator('.chapter').nth(index);
    const title = await controls.nth(index).getAttribute('aria-label');
    await expect(label(page)).toHaveText(`${numerals[index]} · ${title}`);
    await expect(chapter).toHaveClass(/\breading\b/);
    await expect(chapter.getByRole('heading', { name: title })).toBeVisible();
    if (index === 2) {
      await expect(story(page).locator('.skills li.lit')).toHaveCount(5);
      await expect(story(page).locator('.piece:has(img[src*="s3_label_5"])')).toHaveCSS('opacity', '1');
    }
  }
  await expect(next(page)).toBeDisabled();
  expect((await state(page)).sequence).toBe(0);
  await press(story(page).getByRole('button', { name: 'Draw Your Sword', exact: true }));
  await expect(story(page).getByRole('button', { name: 'Begin the Quest' })).toBeVisible({ timeout: 20000 });
  await press(previous(page));
  await settled(page, 5);
  await expect(controls.nth(5)).toHaveAttribute('aria-current', 'step');
  await expect(story(page).locator('[data-sg=world] .layer:has(img[src*="s6_08_golden_resume"])')).toHaveCSS('visibility', 'visible');
  await press(controls.nth(0));
  await settled(page, 0);
  await expect(previous(page)).toBeEnabled();
  await expect(controls.nth(0)).toHaveAttribute('aria-current', 'step');
});

test('Chapter VII presents a standalone sword action and restores it after reversing', async ({ page, isMobile }) => {
  await open(page);
  const select = title => rail(page).getByRole('button', { name: title }).click();
  const action = story(page).getByRole('button', { name: 'Draw Your Sword', exact: true });
  const card = story(page).locator('.chapter[data-chapter=VII]');
  await expect(action).toHaveCount(0);
  await select('The Final Quest');
  await settled(page, 5);
  await next(page).click();
  await settled(page, 6);
  await expect(action).toBeEnabled();
  await expect(card.getByRole('button', { name: 'Read the Chapter' })).toBeVisible();
  await expect(card.getByRole('button', { name: 'Draw Your Sword' })).toHaveCount(0);
  const reader = page.getByRole('dialog', { name: 'Enter the Game' });
  await card.getByRole('button', { name: 'Read the Chapter' }).click();
  await expect(reader).toBeVisible();
  await expect(action).toHaveCount(0);
  await reader.getByRole('button', { name: 'Close chapter' }).click();
  await expect(action).toBeEnabled();
  await previous(page).click();
  await settled(page, 5);
  await expect(action).toHaveCount(0);
  await select('Enter the Game');
  await settled(page, 6);
  await expect(action).toBeEnabled();
  await expect.poll(() => story(page).locator('.sword-cta').evaluate(el => getComputedStyle(el).opacity)).toBe('1');
  const [button, dock, stage] = await Promise.all([action.boundingBox(), previous(page).boundingBox(), story(page).boundingBox()]);
  expect(Math.abs((button.x + button.width / 2) - (stage.x + stage.width / 2))).toBeLessThan(2);
  expect(button.y + button.height).toBeLessThan(dock.y);
  expect(button.height).toBeGreaterThanOrEqual(44);
  if (isMobile) await action.tap();
  else await action.press('Enter');
  await expect(action).toHaveCount(0);
  const disabled = story(page).locator('[data-sg=draw-sword]');
  await expect(disabled).toBeDisabled();
  await disabled.dispatchEvent('click');
  await expect(card).toHaveAttribute('inert', '');
  await expect(story(page).getByRole('button', { name: 'Begin the Quest' })).toBeFocused({ timeout: 12000 });
  await previous(page).click();
  await settled(page, 5);
  await select('Enter the Game');
  await settled(page, 6);
  await expect(action).toBeEnabled();
  expect((await state(page)).sequence).toBe(0);
});

test('Chapter VII sword action follows reduced motion', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The reduced-motion mobile home uses the static portfolio');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, '/intro-preview');
  await rail(page).getByRole('button', { name: 'Enter the Game' }).click();
  const action = story(page).getByRole('button', { name: 'Draw Your Sword', exact: true });
  await expect(action).toBeEnabled();
  expect(await action.evaluate(el => getComputedStyle(el, '::after').animationName)).toBe('none');
  await action.press('Space');
  await expect.poll(async () => (await state(page)).sequence).toBe(1);
  await expect(story(page).getByRole('button', { name: 'Begin the Quest' })).toBeFocused();
});

test('Chapter VII draw can be cancelled and restores the sword action and chapter controls', async ({ page, isMobile }) => {
  await open(page);
  await rail(page).getByRole('button', { name: 'Enter the Game' }).click();
  const draw = story(page).getByRole('button', { name: 'Draw Your Sword', exact: true });
  const cancel = story(page).getByRole('button', { name: 'Cancel draw' });
  await draw.click();
  await expect(cancel).toBeVisible();
  await expect(story(page).locator('[data-sg=chapter-nav]')).toHaveAttribute('inert', '');
  if (isMobile) await cancel.tap();
  else await page.keyboard.press('Escape');
  await expect(draw).toBeFocused();
  await expect(previous(page)).toBeEnabled();
  await expect(cancel).toHaveCount(0);
  expect((await state(page)).sequence).toBe(0);
});

test('Chapter VII fits the blade, reflection and slash after changing stage dimensions', async ({ page }) => {
  await open(page);
  await rail(page).getByRole('button', { name: 'Enter the Game' }).click();
  await expect(story(page).getByRole('button', { name: 'Draw Your Sword' })).toBeEnabled();
  for (const [width, height] of [[375, 667], [390, 844], [430, 932], [768, 1024], [820, 1180], [1024, 1366], [844, 390], [1180, 820], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => {
      document.querySelector('.sg-parallax').scrollIntoView({ block: 'start', behavior: 'instant' });
    });
    const checkpoints = await page.evaluate(() => {
      const select = selector => document.querySelector(selector);
      const stage = select('[data-sg=stage]');
      const world = '[data-sg=world]';
      const fits = element => {
        const rect = element.getBoundingClientRect();
        const crop = stage.getBoundingClientRect();
        const style = getComputedStyle(element);
        const layer = element.closest('.layer');
        return style.visibility === 'visible' && Number(style.opacity) > 0 &&
          (!layer || Number(getComputedStyle(layer).opacity) > 0) &&
          rect.width > 0 && rect.height > 0 &&
          rect.left >= crop.left + 4 && rect.right <= crop.right - 4 &&
          rect.top >= crop.top + 4 && rect.bottom <= crop.bottom - 4;
      };
      const painted = asset => {
        const image = select(`${world} img[src*="${asset}"]`);
        // The desktop compositor covers these stills with a bitmap canvas and hides its source image.
        const bitmap = image.previousElementSibling;
        return getComputedStyle(image).display === 'none' && bitmap?.matches('canvas[data-sg-artwork]')
          ? bitmap : image;
      };
      const render = sequence => (window.__testIntro ?? window.__intro).render(6.4, sequence);
      const gleam = select(`${world} .fx-glint + .fx-glint`);
      const arc = select(`${world} .arc-core`);
      render(.27);
      const samurai = fits(painted('s7_14_slash_frame_04'));
      const drawn = fits(painted('s7_04_katana_blade'));
      render(.4);
      const tip = fits(gleam) && parseFloat(gleam.style.left) > 54;
      render(.534);
      const trail = fits(arc) && Number(getComputedStyle(arc.parentElement).opacity) > 0;
      render(.61);
      const slash = painted('s7_03_sword_slash');
      const ink = fits(slash) && getComputedStyle(slash.closest('.layer')).clipPath === 'none';
      return { samurai, drawn, tip, trail, ink };
    });
    expect(checkpoints, `${width} × ${height}`).toEqual({ samurai: true, drawn: true, tip: true, trail: true, ink: true });
  }
});

test('wheel detents and a long trackpad momentum tail each resolve to one chapter', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Desktop wheel input');
  await open(page);
  const box = await story(page).boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, 120);
  await settled(page, 0);
  await expect.poll(async () => (await state(page)).progress).toBe(.55);
  await expect(label(page)).toHaveText('I · The Beginning');
  // Trackpad-like pixel deltas decay but arrive after the movement has settled.
  // Each event is dispatched within the same burst, including the small tail.
  await story(page).evaluate(async el => {
    const emit = deltaY => el.dispatchEvent(new WheelEvent('wheel', { deltaY, bubbles: true, cancelable: true }));
    for (const delta of [8, 14, 20, 26, 32]) emit(delta);
    await new Promise(resolve => {
      let frames = 0;
      const id = setInterval(() => {
        emit(Math.max(1, 28 - frames * 2));
        if (++frames === 26) { clearInterval(id); resolve(); }
      }, 65);
    });
  });
  await settled(page, 1);
  expect((await state(page)).progress).toBe(1.45);
  await expect(label(page)).toHaveText('II · The Journey');
  await page.waitForTimeout(200);
  // Line-mode input models discrete Firefox wheel detents.
  await story(page).evaluate(el => el.dispatchEvent(new WheelEvent('wheel', {
    deltaY: -3, deltaMode: 1, bubbles: true, cancelable: true,
  })));
  await settled(page, 0);
  expect((await state(page)).progress).toBe(.55);
});

test('keyboard shortcuts, reduced motion, and native nested scrolling', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Desktop keyboard and wheel input');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, '/intro-preview');
  await story(page).focus();
  for (const [key, index] of [['ArrowRight', 0], ['PageDown', 1], ['ArrowDown', 2], ['Space', 3], ['ArrowLeft', 2], ['Shift+Space', 1], ['PageUp', 0], ['ArrowUp', 0], ['End', 6], ['Home', 0]]) {
    await page.keyboard.press(key);
    const position = key === 'Home' || key === 'ArrowUp' ? 0 : [.55, 1.45, 2.81, 3.72, 4.6, 5.75, 6.4][index];
    await expect.poll(async () => (await state(page)).progress).toBe(position);
    expect((await state(page)).transitioning).toBe(false);
  }
  await expect(label(page)).toHaveText('Prologue');
  await expect(story(page)).toBeFocused();
  await rail(page).getByRole('button', { name: 'Mastery' }).click();
  await settled(page, 2);
  await page.addStyleTag({ content: '.sg-parallax [data-sg-overflow] { max-height: 64px; }' });
  await page.setViewportSize({ width: 800, height: 440 });
  await story(page).evaluate(el => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
  const content = story(page).getByRole('region', { name: 'Mastery' });
  await expect(content).toHaveAttribute('tabindex', '0');
  await content.focus();
  await page.keyboard.press('ArrowDown');
  await expect.poll(() => content.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
  await content.evaluate(el => { el.scrollTop = 0; });
  await content.hover();
  await page.mouse.wheel(0, 80);
  await expect.poll(() => content.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
  expect((await state(page)).chapter).toBe(2);
  await expect(content).toBeFocused();
});

test('Balanced mode jumps to the destination without requesting skipped chapter artwork', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Balanced mobile renderer');
  const requests = [];
  page.on('request', request => requests.push(request.url()));
  await page.addInitScript(() => {
    const decode = HTMLImageElement.prototype.decode;
    let active = 0;
    window.__peakArtworkDecodes = 0;
    HTMLImageElement.prototype.decode = async function (...args) {
      if (this.dataset.sgOwned !== 'true') return decode.apply(this, args);
      window.__peakArtworkDecodes = Math.max(window.__peakArtworkDecodes, ++active);
      try { return await decode.apply(this, args); }
      finally { active--; }
    };
  });
  await open(page);
  await rail(page).getByRole('button', { name: 'The Final Quest' }).tap();
  await settled(page, 5);
  expect(requests.some(url => /\/s[234]_/.test(url))).toBe(false);
  await expect(story(page).locator('[data-sg=world] img[src*="s6_08_golden_resume"]')).toBeVisible();
  await expect(story(page).locator('img[src*="s1_08_far_mountains"]')).toHaveCount(0);
  await rail(page).getByRole('button', { name: 'The Beginning' }).tap();
  await settled(page, 0);
  await expect(story(page).locator('img[src*="s1_08_far_mountains"]')).toBeVisible();
  await expect(story(page).locator('img[src*="s6_08_golden_resume"]')).toHaveCount(0);
  expect(await page.evaluate(() => window.__peakArtworkDecodes)).toBe(3);
});

test('Android profile captures real browser touch input and releases the page after the finale', async ({ page, isMobile, browserName }) => {
  test.skip(!isMobile || browserName !== 'chromium', 'Chromium touch input via CDP');
  await open(page);
  await page.addStyleTag({ content: '.sg-parallax .chapter [data-sg-overflow] { max-height: 84px; }' });
  const cdp = await page.context().newCDPSession(page);
  async function swipe(x, y, dx, dy) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (const fraction of [.1, .25, .5, .75, 1]) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx * fraction, y: y + dy * fraction }] });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
  await swipe(200, 480, 160, -15);
  expect((await state(page)).target).toBe(0);
  await swipe(200, 480, 0, -210);
  await expect.poll(async () => (await state(page)).progress).toBe(.55);
  await expect(label(page)).toHaveText('I · The Beginning');
  const reader = story(page).getByRole('region', { name: 'The Beginning' });
  await expect(reader).toHaveAttribute('tabindex', '0');
  const box = await reader.boundingBox();
  await swipe(box.x + 60, box.y + box.height * .8, 0, -box.height * .55);
  await expect.poll(() => reader.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
  expect((await state(page)).target).toBe(.55);
  await swipe(200, 220, 0, 210);
  await expect.poll(async () => (await state(page)).progress).toBe(0);
  await expectPrologue(page);
  await rail(page).getByRole('button', { name: 'Enter the Game' }).tap();
  await settled(page, 6);
  // Outside the reader, scrolling forward can leave the stage before drawing.
  await swipe(300, 365, 0, -200);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(100);
  expect((await state(page)).sequence).toBe(0);
  await story(page).evaluate(el => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
  await story(page).getByRole('button', { name: 'Draw Your Sword', exact: true }).tap();
  await expect.poll(async () => (await state(page)).completed, { timeout: 12000 }).toBe(true);
  await swipe(140, 640, 0, -350);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(100);
});

test('full story restores focus and preserves the settled chapter', async ({ page, isMobile }) => {
  if (!isMobile) await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, isMobile ? '/' : '/intro-preview');
  await rail(page).getByRole('button', { name: 'Darkness Falls' }).click();
  await settled(page, 3);
  const chapter = story(page).locator('.chapter[data-chapter=IV]');
  await expect(chapter).toHaveClass(/\breading\b/);
  await expect(chapter.getByText('But the demon had overlooked one truth.')).toBeHidden();
  const trigger = chapter.getByRole('button', { name: 'Read the Chapter' });
  const before = await state(page);
  const scrollY = await page.evaluate(() => window.scrollY);
  await page.addStyleTag({ content: '.sg-parallax .story-dialog { max-height: 260px; }' });
  await trigger.focus();
  await (isMobile ? trigger.tap() : page.keyboard.press('Enter'));
  const dialog = page.getByRole('dialog', { name: 'Darkness Falls' });
  const close = dialog.getByRole('button', { name: 'Close chapter' });
  await expect(close).toBeFocused();
  const closeBox = await close.boundingBox();
  expect(closeBox.width).toBeGreaterThanOrEqual(44);
  expect(closeBox.height).toBeGreaterThanOrEqual(44);
  await expect(dialog.getByText('But the demon had overlooked one truth.')).toBeVisible();
  await expect(dialog.getByRole('list', { name: 'Themes' })).toBeVisible();
  expect(await next(page).evaluate(button => { button.focus(); return document.activeElement === button; })).toBe(false);
  const reader = dialog.getByRole('region', { name: 'Darkness Falls' });
  if (!isMobile) {
    await reader.focus();
    await page.keyboard.press('End');
  } else {
    await reader.evaluate(el => { el.scrollTop = el.scrollHeight; });
  }
  await expect.poll(() => reader.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
  const readerScroll = await reader.evaluate(el => el.scrollTop);
  if (isMobile) await close.tap();
  else await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
  expect(await state(page)).toMatchObject({ progress: before.progress, target: before.target, sequence: before.sequence });
  expect(await page.evaluate(() => window.scrollY)).toBe(scrollY);
  await (isMobile ? trigger.tap() : page.keyboard.press('Enter'));
  await expect.poll(() => reader.evaluate(el => el.scrollTop)).toBe(readerScroll);
});

test('chronicle navigation updates the scene, resets the reader, and restores focus to the current chapter', async ({ page, isMobile }) => {
  const press = button => isMobile ? button.tap() : button.press('Space');
  await open(page);
  await rail(page).getByRole('button', { name: 'Mastery' }).click();
  await settled(page, 2);
  const mastery = story(page).locator('.chapter[data-chapter=III]').getByRole('button', { name: 'Read the Chapter' });
  await expect(story(page).locator('.chapter[data-chapter=III]')).toHaveClass(/\breading\b/);
  await (isMobile ? mastery.tap() : mastery.click());
  const dialog = page.getByRole('dialog');
  const controls = dialog.getByRole('navigation', { name: 'Chronicle chapters' });
  await expect(controls).toContainText('III of VII');
  await press(controls.getByRole('button', { name: 'Next Darkness Falls' }));
  await expect(dialog).toHaveAccessibleName('Darkness Falls');
  await settled(page, 3);
  await expect(story(page).locator('[data-sg=rail] button[aria-current=step]')).toHaveAccessibleName('Darkness Falls');
  await expect(controls).toContainText('IV of VII');
  await expect(dialog.getByRole('heading', { name: 'Darkness Falls' })).toBeFocused();
  expect(await dialog.getByRole('region').evaluate(el => el.scrollTop)).toBe(0);
  await press(dialog.getByRole('button', { name: 'Close chapter' }));
  await expect(dialog).toBeHidden();
  const darkness = story(page).locator('.chapter[data-chapter=IV]').getByRole('button', { name: 'Read the Chapter' });
  await expect(darkness).toBeFocused();
  await (isMobile ? darkness.tap() : darkness.click());
  await press(controls.getByRole('button', { name: 'Previous Mastery' }));
  await expect(dialog).toHaveAccessibleName('Mastery');
  await settled(page, 2);
  await press(dialog.getByRole('button', { name: 'Close chapter' }));
  await expect(dialog).toBeHidden();
  await expect(mastery).toBeFocused();
});

test('hero opens Chapter I and an overflowing panel owns the entire scroll gesture', async ({ page, isMobile }) => {
  await open(page);
  await page.setViewportSize(isMobile ? { width: 320, height: 568 } : { width: 1024, height: 500 });
  // Force overflow even if the platform paints overlay scrollbars.
  await page.addStyleTag({ content: '.sg-parallax [data-sg-overflow] { max-height: 76px; }' });
  const chapter = story(page).locator('.chapter').first();
  const reader = chapter.locator('[data-sg-overflow]');
  const begin = page.getByRole('button', { name: 'Begin the Journey', exact: true });
  await expect(reader).toHaveCSS('overflow-y', 'hidden');
  await begin.click();
  await expect(chapter).toHaveClass(/\bon\b/);
  if ((await state(page)).transitioning) await expect(reader).toHaveCSS('overflow-y', 'hidden');
  await settled(page, 0);
  await expect.poll(async () => (await state(page)).progress).toBe(.55);
  await expect(reader).toHaveCSS('overflow-y', 'auto');
  await expect(reader).toHaveAttribute('tabindex', '0');
  await expect(chapter.getByRole('heading', { name: 'The Beginning' })).toBeVisible();
  await expect(chapter.getByText('And so, his journey began.')).toHaveCount(0);

  if (!isMobile) {
    await reader.focus();
    await page.keyboard.press('End');
    await expect.poll(() => reader.evaluate(el => el.scrollHeight - el.clientHeight - el.scrollTop)).toBeLessThan(2);
    await reader.hover();
    await page.mouse.wheel(0, 180);
    await story(page).evaluate(el => el.dispatchEvent(new WheelEvent('wheel', { deltaY: 48, bubbles: true, cancelable: true })));
    await page.waitForTimeout(240);
    expect((await state(page)).target).toBe(.55);
  }

  await next(page).click();
  await settled(page, 1);
  await expect(reader).toHaveCSS('overflow-y', 'hidden');
  await expect(reader).not.toHaveAttribute('tabindex');
});
