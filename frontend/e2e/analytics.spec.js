import { env } from 'node:process';
import { devices, expect, test } from '@playwright/test';
import { interceptAnalytics } from './helpers/analytics.js';
import { mockGameApi, observeExperiences } from './helpers/experience.js';

test.skip(env.VITE_GA_MOCK !== 'true', 'Run with VITE_GA_MOCK=true for isolated analytics tests');

const accept = page => page.getByRole('button', { name: 'Accept Analytics', exact: true });
const reject = page => page.getByRole('button', { name: 'Reject Analytics', exact: true });
const preferences = page => page.getByRole('contentinfo', { name: 'Site footer' })
  .getByRole('link', { name: 'Analytics Preferences', exact: true });
const settings = page => page.getByRole('region', { name: 'Analytics preferences' });
const analyticsSwitch = page => settings(page).getByRole('switch', { name: 'Google Analytics', exact: true });
const primary = page => page.getByRole('navigation', { name: 'Primary', exact: true });
async function navigate(page, name) {
  const nav = primary(page);
  if (await nav.getByRole('button', { name: 'Menu', exact: true }).isVisible()) {
    await nav.getByRole('button', { name: 'Menu', exact: true }).click();
  }
  await nav.getByRole('link', { name, exact: true }).click();
}

test('consent, keyboard controls, sanitized SPA history and network withdrawal', async ({ page, browserName }, testInfo) => {
  const tracking = await interceptAnalytics(page);
  await page.goto('/resume?utm_source=LINKEDIN&utm_medium=social&utm_campaign=portfolio&utm_content=privatevalue&email=leak@example.test&token=secrettoken#secret-hash', {
    referer: 'https://www.linkedin.com/account/password-reset?token=referrersecret',
  });
  await expect(accept(page)).toBeVisible();
  await expect(page.locator('#samurai-greg-google-tag')).toHaveCount(0);
  expect(tracking.tagRequests).toHaveLength(0);
  expect(tracking.payloads).toHaveLength(0);
  if (testInfo.project.name === 'chromium' || testInfo.project.name === 'mobile-webkit') {
    await page.screenshot({ path: testInfo.outputPath('analytics-consent.png'), animations: 'disabled' });
  }
  await accept(page).focus();
  await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab');
  await expect(reject(page)).toBeFocused();
  await page.keyboard.press('Enter');
  await page.reload();
  await expect(accept(page)).toHaveCount(0);
  expect(tracking.tagRequests).toHaveLength(0);
  expect(tracking.payloads).toHaveLength(0);

  await preferences(page).click();
  await expect(page.getByText('Google Analytics starts only after you accept it, wherever you visit from.', { exact: false })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Regional analytics settings', exact: true })).toHaveCount(0);
  await analyticsSwitch(page).click();
  await page.goBack();
  await expect.poll(() => tracking.events('page_view').length).toBe(2);
  expect(tracking.events('page_view')[1]).toMatchObject({
    page_path: '/resume',
    page_title: 'Gregory W. Rzeczko — Professional Résumé',
    page_location: expect.stringMatching(/\/resume\?utm_source=linkedin&utm_medium=social&utm_campaign=portfolio$/),
  });
  expect(tracking.tagRequests).toHaveLength(1);
  expect(await page.evaluate(() => document.cookie)).toContain('_ga=fixture');
  await navigate(page, 'Press & Recognition');
  await expect.poll(() => tracking.events('page_view').length).toBe(3);
  await page.goBack();
  await expect.poll(() => tracking.events('page_view').length).toBe(4);
  await page.goForward();
  await expect.poll(() => tracking.events('page_view').length).toBe(5);
  expect(tracking.events('page_view').map(item => item.page_path)).toEqual(['/privacy', '/resume', '/press', '/resume', '/press']);
  expect(tracking.events('page_view')[2]).toMatchObject({
    page_title: 'Gregory Rzeczko & Samurai Greg — Press & Recognition',
    page_referrer: expect.stringMatching(/\/resume$/),
  });
  await preferences(page).click();
  await expect.poll(() => tracking.events('page_view').length).toBe(6);
  if (testInfo.project.name === 'chromium') {
    await page.screenshot({ path: testInfo.outputPath('analytics-privacy.png'), fullPage: true, animations: 'disabled' });
  }
  await analyticsSwitch(page).click();
  expect(await page.evaluate(() => document.cookie)).not.toContain('_ga=');
  await navigate(page, 'Résumé');
  await page.getByRole('link', { name: /Download PDF/ }).click();
  expect(tracking.payloads).toHaveLength(6);
  await preferences(page).click();
  await analyticsSwitch(page).click();
  await expect.poll(() => tracking.events('page_view').length).toBe(7);
  expect(tracking.tagRequests).toHaveLength(1);
  expect(tracking.events('resume_download')).toHaveLength(0);
  expect(JSON.stringify(tracking.payloads)).not.toMatch(/leak|secrettoken|secret-hash|referrersecret|privatevalue/);
  expect(tracking.external).toEqual([]);
});

test('the privacy switch leaves an undecided visitor off and saves only deliberate changes', async ({ page, isMobile }) => {
  const tracking = await interceptAnalytics(page);
  const savedChoice = () => page.evaluate(() => localStorage.getItem('samurai-greg-analytics'));
  await page.goto('/privacy');
  const control = analyticsSwitch(page);
  await expect(control).toBeEnabled();
  await expect(control).not.toBeChecked();
  await expect(control).toHaveAccessibleDescription(/Analytics are disabled/);
  await expect(accept(page)).toHaveCount(0);
  await expect(reject(page)).toHaveCount(0);
  expect(await savedChoice()).toBeNull();
  expect(tracking.tagRequests).toHaveLength(0);
  await page.goto('/resume');
  await expect(accept(page)).toBeVisible();
  await expect(reject(page)).toBeVisible();
  await page.goBack();
  await expect(control).toBeEnabled();
  await control.scrollIntoViewIfNeeded();
  await touchTarget(control);

  if (isMobile) await control.tap();
  else await control.press('Space');
  await expect(control).toBeChecked();
  await expect(control).toHaveAccessibleDescription('Analytics are enabled.');
  expect(await savedChoice()).toBe('accepted');
  await expect.poll(() => tracking.events('page_view').length).toBe(1);

  if (isMobile) await control.tap();
  else await control.press('Enter');
  await expect(control).not.toBeChecked();
  await expect(control).toHaveAccessibleDescription('Analytics are disabled.');
  expect(await savedChoice()).toBe('rejected');
  await page.reload();
  await expect(control).not.toBeChecked();
  expect(tracking.tagRequests).toHaveLength(1);
  expect(tracking.events('page_view')).toHaveLength(1);
  expect(tracking.external).toEqual([]);
});

for (const failure of ['blocked script', 'failed collection']) {
  test(failure + ' leaves the portfolio usable', async ({ page }) => {
    const tracking = await interceptAnalytics(page, { blocked: failure === 'blocked script', networkFailure: failure === 'failed collection' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('/resume');
    await accept(page).click();
    await expect.poll(() => tracking.tagRequests.length).toBe(1);
    await navigate(page, 'Press & Recognition');
    await expect(page.getByRole('heading', { name: 'Press & Recognition', exact: true })).toBeVisible();
    if (failure === 'blocked script') expect(tracking.payloads).toHaveLength(0);
    else await expect.poll(() => tracking.events('page_view').length).toBe(2);
    expect(errors).toEqual([]);
    expect(tracking.external).toEqual([]);
  });
}

test('download and sharing success events and bounded project and press identifiers', async ({ page }) => {
  const tracking = await interceptAnalytics(page);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { value: async () => {
      if (window.cancelShare) throw new DOMException('Canceled', 'AbortError');
    } });
    Object.defineProperty(navigator, 'canShare', { value: () => true });
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => {
      if (window.failCopy) throw new Error('Clipboard failed');
    } } });
  });
  await page.context().route(/https?:\/\/(?:www\.)?(?:phaser\.io|musicbattlex\.com)\//, route => route.fulfill({ body: 'Fixture' }));
  await page.goto('/resume');
  await accept(page).click();
  await expect.poll(() => tracking.events('page_view').length).toBe(1);
  await page.getByRole('link', { name: /Download PDF/ }).click();
  await page.getByRole('link', { name: /Download DOCX/ }).click();
  await expect.poll(() => tracking.events('resume_download').map(item => item.file_format)).toEqual(['pdf', 'docx']);
  const controls = page.getByRole('group', { name: 'Résumé downloads and sharing' });
  await controls.getByRole('button', { name: 'Share Résumé' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Share via device' }).click();
  await dialog.getByRole('button', { name: 'Copy link' }).click();
  await expect.poll(() => tracking.events('share').map(item => item.method)).toEqual(['native', 'clipboard']);
  await page.evaluate(() => { window.cancelShare = true; window.failCopy = true; });
  await dialog.getByRole('button', { name: 'Share via device' }).click();
  await dialog.getByText('Choose a sharing option below.').waitFor();
  await dialog.getByRole('button', { name: 'Copy link' }).click();
  await dialog.getByText('Copy the link from the field below.').waitFor();
  await dialog.getByRole('button', { name: 'Close sharing' }).click();
  await page.getByRole('link', { name: 'www.musicbattlex.com', exact: true }).first().click();
  await expect.poll(() => tracking.events('project_link_click').length).toBe(1);
  expect(tracking.events('project_link_click')[0]).toMatchObject({ project_id: 'music_battle_x', source_surface: 'resume_page' });
  await navigate(page, 'Press & Recognition');
  await page.locator('.press-article-link').click();
  await expect.poll(() => tracking.events('press_article_click').length).toBe(1);
  expect(tracking.events('press_article_click')[0]).toMatchObject({ publication: 'Phaser News', article_id: 'samurai_greg_phaser_resume_game' });
  expect(tracking.events('share')).toHaveLength(2);
});

test('Hall of Fame filters change view without extra page views', async ({ page }) => {
  const tracking = await interceptAnalytics(page);
  await mockGameApi(page);
  await page.goto('/resume');
  await accept(page).click();
  await navigate(page, 'Hall of Fame');
  await page.getByRole('button', { name: 'Mobile', exact: true }).click();
  await page.getByRole('button', { name: 'Mobile', exact: true }).click();
  await page.getByRole('button', { name: 'All Devices', exact: true }).click();
  await expect.poll(() => tracking.events('leaderboard_view').map(event => event.selected_device)).toEqual(['all', 'mobile', 'all']);
  expect(tracking.events('leaderboard_filter').map(event => event.selected_device)).toEqual(['mobile', 'all']);
  expect(tracking.events('page_view').map(event => event.page_path)).toEqual(['/resume', '/hall-of-fame']);
});

test('contact tracks one confirmed conversion with an empty analytics PII surface', async ({ page }) => {
  test.skip(!env.VITE_RECAPTCHA_SITE_KEY, 'Set a fake VITE_RECAPTCHA_SITE_KEY for this test');
  const tracking = await interceptAnalytics(page);
  await page.addInitScript(() => {
    window.grecaptcha = {
      ready: callback => callback(),
      render: (_container, options) => {
        window.captchaCallback = options.callback;
        setTimeout(() => window.captchaCallback('private-recaptcha-test'), 0);
        return 7;
      },
      reset: () => {},
    };
  });
  let success = false;
  let posts = 0;
  await page.route(/\/api\/contact$/, route => {
    posts++;
    return route.fulfill({ status: success ? 200 : 422, json: { success, message: success ? 'Fixture sent' : 'Fixture rejected' } });
  });
  async function fillContact() {
    await page.locator('#contact-name').fill('Private Test Name');
    await page.locator('#contact-email').fill('leak@example.test');
    await page.locator('#contact-subject').fill('Private Test Subject');
    await page.locator('#contact-message').fill('Private Test Message');
  }
  const submit = page.locator('button[type=submit]');
  await page.goto('/contact');
  await accept(page).click();
  await fillContact();
  await submit.click();
  await expect(page.getByText('Fixture rejected')).toBeVisible();
  expect(tracking.events('generate_lead')).toHaveLength(0);

  success = true;
  await page.reload();
  await fillContact();
  await page.locator('#contact-reference').evaluate(input => {
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    set.call(input, 'honeypot-fixture');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await submit.click();
  await expect(page.getByText('Fixture sent')).toBeVisible();
  expect(tracking.events('generate_lead')).toHaveLength(0);
  await fillContact();
  await page.evaluate(() => window.captchaCallback('private-recaptcha-test'));
  await submit.click();
  await expect(page.getByText('Fixture sent')).toBeVisible();
  await expect.poll(() => tracking.events('generate_lead').length).toBe(1);
  expect(posts).toBe(3);
  expect(JSON.stringify(tracking.payloads)).not.toMatch(/Private Test|leak@example\.test|private-recaptcha-test|honeypot-fixture/);
});

test('Prologue, restored positions and replay do not record chapter views', async ({ page, isMobile }) => {
  const tracking = await interceptAnalytics(page);
  await page.goto('/');
  await accept(page).click();
  await expect.poll(() => tracking.events('page_view').length).toBe(1);
  const label = page.locator('[data-sg=chapter-label]');
  const alignStage = async () => {
    await page.locator('.sg-parallax').evaluate(el => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
    await expect(page.locator('[data-sg=loader]')).toHaveClass('done');
  };
  const press = button => isMobile ? button.tap() : button.click();
  const chapterViews = () => tracking.events('chapter_view').map(event => event.chapter_number);
  await alignStage();
  await expect(label).toHaveText('Prologue');
  expect(chapterViews()).toEqual([]);

  await press(page.getByRole('button', { name: 'Next chapter' }));
  await expect.poll(chapterViews).toEqual([1]);
  await press(page.getByRole('button', { name: 'Previous chapter' }));
  await expect.poll(() => tracking.events('chapter_navigation').at(-1)?.to_chapter).toBe(0);
  await expect(label).toHaveText('Prologue');
  expect(chapterViews()).toEqual([1]);

  await press(page.getByRole('button', { name: 'Next chapter' }));
  await expect.poll(chapterViews).toEqual([1, 1]);
  await page.reload();
  await alignStage();
  await expect(label).toHaveText('I · The Beginning');
  await expect.poll(() => tracking.events('page_view').length).toBe(2);
  await press(page.getByRole('link', { name: 'Samurai Greg, return to the beginning' }));
  await alignStage();
  await expect(label).toHaveText('Prologue');
  await press(page.getByRole('button', { name: 'Next chapter' }));
  await expect.poll(chapterViews).toEqual([1, 1, 1]);
});

test('cinematic events use settled chapters, deliberate folios and the sword sequence', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Desktop chapter test uses keyboard focus and reduced motion');
  const tracking = await interceptAnalytics(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await observeExperiences(page);
  await page.goto('/');
  await accept(page).click();
  await expect(page.locator('[data-sg=loader]')).toHaveClass('done');
  expect(tracking.events('cinematic_start')).toHaveLength(0);
  expect(tracking.events('audio_toggle')).toHaveLength(0);
  const audio = page.getByRole('button', { name: /Background audio/ });
  await audio.click();
  await expect(audio).toHaveAttribute('aria-pressed', 'true', { timeout: 15000 });
  await audio.click();
  await expect.poll(() => tracking.events('audio_toggle').map(event => [event.audio_enabled, event.experience]))
    .toEqual([[true, 'cinematic'], [false, 'cinematic']]);
  const intro = page.locator('.sg-parallax');
  await page.getByRole('button', { name: 'Begin the Journey', exact: true }).click();
  await expect.poll(() => tracking.events('chapter_view').map(event => event.chapter_number)).toEqual([1]);
  await intro.locator('.chapter.on').getByRole('button', { name: 'Read the Chapter' }).click();
  await expect.poll(() => tracking.events('chapter_read').length).toBe(1);
  await page.keyboard.press('Escape');
  await intro.getByRole('button', { name: 'Enter the Game', exact: true }).click();
  await expect.poll(() => tracking.events('chapter_view').map(event => event.chapter_number)).toEqual([1, 7]);
  await page.setViewportSize({ width: 1200, height: 850 });
  await intro.getByRole('button', { name: 'Draw Your Sword', exact: true }).click();
  await expect.poll(() => tracking.events('cinematic_complete').length).toBe(1);
  expect(tracking.events('cinematic_complete')[0]).toMatchObject({ chapters_viewed: 2, chapters_read: 1 });
  expect(tracking.events('chapter_navigation')).toEqual([expect.objectContaining({ from_chapter: 1, to_chapter: 7, navigation_method: 'chapter_rail' })]);
  expect(tracking.events('sword_draw')).toHaveLength(1);
  expect(tracking.events('page_view')).toHaveLength(1);
});

test('game entry, actual start, death and fullscreen preserve the active attempt', async ({ page, isMobile }) => {
  const tracking = await interceptAnalytics(page);
  await mockGameApi(page);
  await observeExperiences(page);
  await page.goto('/');
  await accept(page).click();
  await primary(page).getByRole('button', { name: 'Play Game', exact: true }).click();
  await expect.poll(() => tracking.events('game_enter').length).toBe(1);
  expect(tracking.events('game_enter')[0].entry_source).toBe('navigation');
  expect(tracking.events('game_start')).toHaveLength(0);
  await expect(page.locator('.analytics-preferences')).toBeHidden();
  if (isMobile) {
    await expect(page.getByRole('heading', { name: /Rotate your device/ })).toBeVisible();
    const viewport = page.viewportSize();
    await page.setViewportSize({ width: viewport.height, height: viewport.width });
  }
  await page.getByRole('button', { name: 'BEGIN JOURNEY', exact: true }).click();
  await expect.poll(() => tracking.events('game_start').length).toBe(1);
  await page.evaluate(() => {
    const scene = window.__testGame.scene.keys.Level1;
    scene.handlePlayerDeathRespawn();
    scene.handlePlayerDeathRespawn();
  });
  await expect.poll(() => tracking.events('player_death').length).toBe(1);
  expect(tracking.events('player_death')[0]).toMatchObject({ zone_id: 'education', death_count: 1 });
  await page.getByRole('button', { name: isMobile ? 'Exit fullscreen' : 'Close fullscreen and return to inline game', exact: true }).click();
  await expect.poll(() => tracking.events('fullscreen_toggle').map(event => event.fullscreen_enabled)).toContain(false);
  expect(tracking.events('game_exit')).toHaveLength(0);
  expect(tracking.events('page_view')).toHaveLength(1);
  if (!isMobile) {
    await navigate(page, 'Résumé');
    const leave = page.getByRole('alertdialog', { name: 'Leave this quest?' });
    await leave.getByRole('button', { name: 'Leave quest', exact: true }).click();
    await expect.poll(() => tracking.events('game_exit').length).toBe(1);
    expect(tracking.events('game_exit')[0]).toMatchObject({ progression_stage: 'exploration', codices_collected: 0 });
    await expect.poll(() => tracking.events('page_view').map(event => event.page_path)).toEqual(['/', '/resume']);
  }
});


const floatingConsent = page => page.locator('.analytics-preferences');

async function touchTarget(locator) {
  await expect(locator).toBeVisible();
  const result = await locator.evaluate(element => {
    const rect = element.getBoundingClientRect();
    const viewport = window.visualViewport;
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    return {
      x, y, width: rect.width, height: rect.height,
      inViewport: rect.left >= viewport.offsetLeft && rect.top >= viewport.offsetTop &&
        rect.right <= viewport.offsetLeft + viewport.width && rect.bottom <= viewport.offsetTop + viewport.height,
      unobstructed: element.contains(document.elementFromPoint(x, y)),
    };
  });
  expect(result.inViewport).toBe(true);
  expect(result.unobstructed).toBe(true);
  expect(result.width).toBeGreaterThanOrEqual(44);
  expect(result.height).toBeGreaterThanOrEqual(44);
  return result;
}

const landscapes = {
  'mobile-webkit': devices['iPhone 13 landscape'].viewport,
  'mobile-chromium': devices['Pixel 7 landscape'].viewport,
  'tablet-webkit': devices['iPad (gen 7) landscape'].viewport,
};

for (const size of ['default', 'landscape', 'short landscape']) {
  test(`initial consent leaves the footer preferences link clear in the ${size} viewport`, async ({ page, isMobile, browserName }, testInfo) => {
    test.skip(size === 'short landscape' && testInfo.project.name !== 'mobile-webkit', 'Cover the narrow landscape case in WebKit');
    if (size === 'landscape') await page.setViewportSize(landscapes[testInfo.project.name] ?? { width: 800, height: 500 });
    if (size === 'short landscape') await page.setViewportSize({ width: 568, height: 320 });
    const tracking = await interceptAnalytics(page);
    const path = size === 'short landscape' ? '/' : '/resume';
    await page.goto(path);
    await expect(accept(page)).toBeVisible();
    await page.evaluate(async () => {
      await document.fonts.ready;
      window.scrollTo(0, document.documentElement.scrollHeight);
    });

    const banner = page.getByRole('complementary', { name: 'Analytics preferences' });
    const footer = page.getByRole('contentinfo', { name: 'Site footer' });
    const link = preferences(page);
    await expect(banner).toMatchAriaSnapshot(`
      - complementary "Analytics preferences":
        - button "Accept Analytics"
        - button "Reject Analytics"
        - link "Privacy notice"
    `);
    await expect(footer.getByRole('link', { name: 'Analytics Preferences', exact: true })).toHaveAttribute('href', '/privacy#analytics-settings');
    const target = await touchTarget(link);
    await touchTarget(accept(page));
    await touchTarget(reject(page));
    const panel = await banner.boundingBox();
    const linkBox = await link.boundingBox();
    expect(
      linkBox.x + linkBox.width <= panel.x || panel.x + panel.width <= linkBox.x ||
      linkBox.y + linkBox.height <= panel.y || panel.y + panel.height <= linkBox.y,
      'the footer link and consent banner must have disjoint bounding boxes',
    ).toBe(true);

    if (isMobile) await page.touchscreen.tap(target.x, target.y);
    else {
      await footer.getByRole('link', { name: 'Phaser 4', exact: true }).focus();
      await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab');
      await expect(link).toBeFocused();
      await page.keyboard.press('Enter');
    }
    await expect(page).toHaveURL(/\/privacy#analytics-settings$/);
    await expect(settings(page).getByRole('heading')).toBeFocused();
    await expect(analyticsSwitch(page)).not.toBeChecked();
    expect(await page.evaluate(() => localStorage.getItem('samurai-greg-analytics'))).toBeNull();
    expect(tracking.tagRequests).toHaveLength(0);
  });
}

for (const orientation of ['portrait', 'landscape']) {
  for (const choice of ['accept', 'reject']) {
    test(`initial consent is in the ${orientation} viewport and ${choice} works on the first tap`, async ({ page, isMobile }, testInfo) => {
      test.skip(!isMobile && orientation === 'portrait', 'Desktop exercises the short landscape viewport');
      if (orientation === 'landscape') {
        await page.setViewportSize(landscapes[testInfo.project.name] ?? { width: 1280, height: 720 });
      }
      const tracking = await interceptAnalytics(page);
      await page.goto('/');
      await expect(floatingConsent(page)).toHaveCount(1);
      await expect(floatingConsent(page)).toHaveCSS('position', 'fixed');
      const yes = await touchTarget(accept(page));
      const no = await touchTarget(reject(page));
      const privacy = floatingConsent(page).getByRole('link', { name: 'Privacy notice' });
      await touchTarget(privacy);
      expect(Math.abs(yes.width - no.width)).toBeLessThan(2);
      expect(await page.evaluate(() => scrollY)).toBe(0);
      expect(tracking.tagRequests).toHaveLength(0);
      expect(tracking.payloads).toHaveLength(0);
      const primaryGame = primary(page).getByRole('button', { name: 'Play Game', exact: true });
      await touchTarget(primaryGame);
      const begin = page.locator('.portfolio-opening').getByRole('button', { name: 'Begin the Journey', exact: true });
      if (await begin.isVisible()) await touchTarget(begin);

      const { x, y } = choice === 'accept' ? yes : no;
      if (isMobile) await page.touchscreen.tap(x, y);
      else await page.mouse.click(x, y);
      await expect(preferences(page)).toBeVisible();
      const saved = choice === 'accept' ? 'accepted' : 'rejected';
      expect(await page.evaluate(() => localStorage.getItem('samurai-greg-analytics'))).toBe(saved);
      if (choice === 'accept') {
        await expect.poll(() => tracking.events('page_view').length).toBe(1);
        expect(tracking.tagRequests).toHaveLength(1);
      } else {
        expect(tracking.tagRequests).toHaveLength(0);
        expect(tracking.payloads).toHaveLength(0);
      }
      await page.reload();
      await expect(floatingConsent(page)).toHaveCount(0);
      await preferences(page).click();
      await expect(page).toHaveURL(/\/privacy#analytics-settings$/);
      await expect(settings(page).getByRole('heading')).toBeFocused();
      await expect(analyticsSwitch(page)).toHaveAttribute('aria-checked', String(choice === 'accept'));
      await touchTarget(analyticsSwitch(page));
      await expect(floatingConsent(page)).toHaveCount(0);
      await expect(page.getByRole('region', { name: 'Analytics preferences' })).toHaveCount(1);
      expect(tracking.external).toEqual([]);
    });
  }
}

for (const orientation of ['portrait', 'landscape']) {
  test(`mobile chapter navigation keeps initial consent available in ${orientation} and yields to the finale`, async ({ page, isMobile }, testInfo) => {
    test.skip(!isMobile, 'The compact strip and chapter dock share mobile viewport space');
    if (orientation === 'landscape') await page.setViewportSize(landscapes[testInfo.project.name]);
    const tracking = await interceptAnalytics(page);
    await page.goto('/');
    if (orientation === 'landscape') {
      await page.locator('.portfolio-opening').getByRole('button', { name: 'Begin the Journey', exact: true }).tap();
    }
    await expect(page.locator('[data-sg=loader]')).toHaveClass('done', { timeout: 15000 });
    if (orientation === 'landscape') {
      await expect(page.locator('.chapter[data-chapter=I].reading')).toBeVisible();
    }
    const nav = page.getByRole('navigation', { name: 'Chapter navigation', exact: true });
    const next = nav.getByRole('button', { name: 'Next chapter' });
    if (orientation === 'portrait') {
      // The cinematic loader can finish fading after it receives the done class.
      await next.tap({ trial: true });
      const { x, y } = await touchTarget(next);
      await page.touchscreen.tap(x, y);
      await expect(page.locator('.chapter[data-chapter=I].reading')).toBeVisible();
    }
    await touchTarget(accept(page));
    await touchTarget(reject(page));
    await touchTarget(next);
    const folio = page.locator('.chapter.reading').getByRole('button', { name: 'Read the Chapter' });
    await touchTarget(folio);
    await folio.tap();
    const story = page.locator('dialog[data-sg=story-dialog]');
    await expect(story).toBeVisible();
    await expect(floatingConsent(page)).toBeHidden();
    await story.getByRole('button', { name: /close/i }).tap();
    await touchTarget(accept(page));
    await page.getByRole('navigation', { name: 'Story chapters', exact: true })
      .getByRole('button', { name: 'Enter the Game', exact: true }).tap();
    await expect(floatingConsent(page)).toBeHidden();
    await expect(page.getByRole('button', { name: 'Draw Your Sword', exact: true })).toBeVisible();
    expect(tracking.tagRequests).toHaveLength(0);
    expect(tracking.payloads).toHaveLength(0);
  });
}

test('the undecided mobile consent prompt returns after leaving the game presentation', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Mobile inline controls own the viewport while in game');
  const tracking = await interceptAnalytics(page);
  await mockGameApi(page);
  await page.goto('/');
  await touchTarget(accept(page));
  await primary(page).getByRole('button', { name: 'Play Game', exact: true }).tap();
  await expect(page.getByRole('heading', { name: /Rotate your device/ })).toBeVisible();
  await expect(floatingConsent(page)).toBeHidden();
  const options = page.getByRole('navigation', { name: 'Game options' });
  await options.getByRole('button', { name: 'Replay Intro', exact: true }).tap();
  await touchTarget(accept(page));
  await touchTarget(reject(page));
  await expect(floatingConsent(page)).toHaveCount(1);
  expect(tracking.tagRequests).toHaveLength(0);
});


test('initial consent fits the static opening on a narrow phone', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile-webkit', 'Exercises a narrow reduced-motion iPhone viewport');
  await interceptAnalytics(page);
  await page.setViewportSize({ width: 320, height: 568 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.locator('.mobile-opening:not(.mobile-opening--animated)')).toBeVisible();
  await touchTarget(accept(page));
  await touchTarget(reject(page));
  await touchTarget(floatingConsent(page).getByRole('link', { name: 'Privacy notice' }));
  expect(await page.evaluate(() => ({ viewport: innerWidth, width: document.documentElement.scrollWidth })))
    .toEqual({ viewport: 320, width: 320 });
});

for (const orientation of ['portrait', 'landscape']) {
  test(`initial consent preferences are unobtrusive by default in ${orientation}`, async ({ page, isMobile }, testInfo) => {
    test.skip(!isMobile && orientation === 'portrait', 'Desktop uses its native viewport');
    if (isMobile && orientation === 'landscape') await page.setViewportSize(landscapes[testInfo.project.name]);
    const tracking = await interceptAnalytics(page, { policy: 'opt_out_permitted' });
    await page.goto('/');
    await expect.poll(() => tracking.events('page_view').length).toBe(1);
    expect(tracking.tagRequests).toHaveLength(1);
    await expect(accept(page)).toHaveCount(0);
    await expect(reject(page)).toHaveCount(0);
    await expect(floatingConsent(page)).toHaveCount(0);
    const link = preferences(page);
    await link.scrollIntoViewIfNeeded();
    const footerTarget = await touchTarget(link);
    if (isMobile) await page.touchscreen.tap(footerTarget.x, footerTarget.y);
    else await page.mouse.click(footerTarget.x, footerTarget.y);
    await expect(page).toHaveURL(/\/privacy#analytics-settings$/);
    await expect(settings(page).getByRole('heading')).toBeFocused();
    await expect(settings(page).getByRole('status')).toContainText('Optional usage analytics are enabled');
    await expect.poll(() => tracking.events('page_view').map(item => item.page_path)).toEqual(['/', '/privacy']);
    await expect(analyticsSwitch(page)).toBeChecked();
    const disable = await touchTarget(analyticsSwitch(page));
    if (isMobile) await page.touchscreen.tap(disable.x, disable.y);
    else await page.mouse.click(disable.x, disable.y);
    expect(await page.evaluate(() => localStorage.getItem('samurai-greg-analytics'))).toBe('rejected');
    await page.goto('/');
    await expect(page.locator('.portfolio-opening')).toBeVisible();
    await expect(floatingConsent(page)).toHaveCount(0);
    await preferences(page).click();
    await expect(settings(page).getByRole('status')).toHaveText('Analytics are disabled.');
    await expect(settings(page)).toHaveCount(1);
    expect(tracking.tagRequests).toHaveLength(1);
    expect(tracking.events('page_view')).toHaveLength(2);
    await analyticsSwitch(page).click();
    await expect.poll(() => tracking.events('page_view').map(item => item.page_path)).toEqual(['/', '/privacy', '/privacy']);
    expect(tracking.external).toEqual([]);
  });
}

test('a slow policy preserves navigation and never replays earlier events', async ({ page }) => {
  let release;
  const hold = new Promise(resolve => { release = resolve; });
  const tracking = await interceptAnalytics(page, { policy: async route => {
    await hold;
    await route.fulfill({ json: { analytics_policy: 'opt_out_permitted', policy_version: '2' } });
  } });
  await page.goto('/resume', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('link', { name: /Download PDF/ })).toBeVisible();
  await expect(floatingConsent(page)).toHaveCount(0);
  await expect(preferences(page)).toBeAttached();
  expect(tracking.tagRequests).toHaveLength(0);
  await page.evaluate(() => document.querySelector('a[download]').click());
  release();
  await expect.poll(() => tracking.events('page_view').map(item => item.page_path)).toEqual(['/resume']);
  expect(tracking.events('resume_download')).toHaveLength(0);
  expect(await page.evaluate(() => localStorage.getItem('samurai-greg-analytics'))).toBeNull();
  expect(JSON.stringify(tracking.payloads)).not.toMatch(/analytics_policy|policy_version|US-OR/);
});

test('unknown policy keeps consent in the viewport', async ({ page }) => {
  const tracking = await interceptAnalytics(page, { policy: 'unknown' });
  await page.goto('/');
  await touchTarget(accept(page));
  await touchTarget(reject(page));
  expect(tracking.tagRequests).toHaveLength(0);
});

for (const source of ['navigator', 'server', 'Do Not Track', 'global disable']) {
  test(`a ${source} privacy signal takes precedence over saved acceptance`, async ({ page }) => {
    const policy = { server: 'privacy_signal', 'global disable': 'disabled' }[source] ?? 'consent_required';
    const tracking = await interceptAnalytics(page, { policy });
    await page.addInitScript(mode => {
      localStorage.setItem('samurai-greg-analytics', 'accepted');
      if (mode === 'navigator') Object.defineProperty(navigator, 'globalPrivacyControl', { value: true });
      if (mode === 'Do Not Track') Object.defineProperty(navigator, 'doNotTrack', { value: '1' });
    }, source);
    await page.goto('/privacy');
    await expect(page.getByRole('status')).toContainText(source === 'global disable'
      ? 'Analytics collection is currently disabled.'
      : 'your browser sends a privacy signal');
    await expect(analyticsSwitch(page)).toBeDisabled();
    await expect(analyticsSwitch(page)).not.toBeChecked();
    await expect(accept(page)).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem('samurai-greg-analytics'))).toBe('accepted');
    expect(tracking.tagRequests).toHaveLength(0);
  });
}

test('withdrawal synchronizes with already enabled tabs', async ({ context, page }) => {
  const other = await context.newPage();
  const first = await interceptAnalytics(page, { policy: 'opt_out_permitted' });
  const second = await interceptAnalytics(other, { policy: 'opt_out_permitted' });
  await Promise.all([page.goto('/privacy'), other.goto('/resume')]);
  await expect.poll(() => first.events('page_view').length).toBe(1);
  await expect.poll(() => second.events('page_view').length).toBe(1);
  await analyticsSwitch(page).click();
  await preferences(other).click();
  await expect(settings(other).getByRole('status')).toHaveText('Analytics are disabled.');
  await expect(analyticsSwitch(other)).not.toBeChecked();
  await navigate(other, 'Press & Recognition');
  await expect(other).toHaveURL(/\/press$/);
  expect(second.events('page_view')).toHaveLength(1);
});
