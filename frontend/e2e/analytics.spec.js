import { env } from 'node:process';
import { expect, test } from '@playwright/test';
import { interceptAnalytics } from './helpers/analytics.js';
import { mockGameApi, observeExperiences } from './helpers/experience.js';

test.skip(env.VITE_GA_MOCK !== 'true', 'Run with VITE_GA_MOCK=true for isolated analytics tests');

const accept = page => page.getByRole('button', { name: 'Accept Analytics', exact: true });
const reject = page => page.getByRole('button', { name: 'Reject Analytics', exact: true });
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

  await page.getByRole('button', { name: 'Analytics preferences', exact: true }).click();
  await accept(page).click();
  await expect.poll(() => tracking.events('page_view').length).toBe(1);
  expect(tracking.events('page_view')[0]).toMatchObject({
    page_path: '/resume',
    page_title: 'Gregory W. Rzeczko — Professional Résumé',
    page_location: expect.stringMatching(/\/resume\?utm_source=linkedin&utm_medium=social&utm_campaign=portfolio$/),
  });
  expect(tracking.tagRequests).toHaveLength(1);
  expect(await page.evaluate(() => document.cookie)).toContain('_ga=fixture');
  await navigate(page, 'Press & Recognition');
  await expect.poll(() => tracking.events('page_view').length).toBe(2);
  await page.goBack();
  await expect.poll(() => tracking.events('page_view').length).toBe(3);
  await page.goForward();
  await expect.poll(() => tracking.events('page_view').length).toBe(4);
  expect(tracking.events('page_view').map(item => item.page_path)).toEqual(['/resume', '/press', '/resume', '/press']);
  expect(tracking.events('page_view')[1]).toMatchObject({
    page_title: 'Gregory Rzeczko & Samurai Greg — Press & Recognition',
    page_referrer: expect.stringMatching(/\/resume$/),
  });
  await page.getByRole('link', { name: 'Privacy & analytics' }).click();
  await expect.poll(() => tracking.events('page_view').length).toBe(5);
  if (testInfo.project.name === 'chromium') {
    await page.screenshot({ path: testInfo.outputPath('analytics-privacy.png'), fullPage: true, animations: 'disabled' });
  }
  await reject(page).click();
  expect(await page.evaluate(() => document.cookie)).not.toContain('_ga=');
  await navigate(page, 'Résumé');
  await page.getByRole('link', { name: /Download PDF/ }).click();
  expect(tracking.payloads).toHaveLength(5);
  await page.getByRole('button', { name: 'Analytics preferences', exact: true }).click();
  await accept(page).click();
  await expect.poll(() => tracking.events('page_view').length).toBe(6);
  expect(tracking.tagRequests).toHaveLength(1);
  expect(tracking.events('resume_download')).toHaveLength(0);
  expect(JSON.stringify(tracking.payloads)).not.toMatch(/leak|secrettoken|secret-hash|referrersecret|privatevalue/);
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
  if (isMobile) {
    const flow = page.locator('.analytics-preferences[data-analytics-in-flow]');
    await expect(flow).toHaveCSS('position', 'static');
    const opening = await page.locator('.portfolio-opening').boundingBox();
    const panel = await flow.boundingBox();
    expect(panel.y).toBeGreaterThanOrEqual(opening.y + opening.height);
  }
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
