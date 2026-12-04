import { expect, test } from '@playwright/test';
import { exitFullscreenQuest, mockGameApi, observeExperiences } from './helpers/experience.js';

const homepage = 'https://rzeczko.com/';
const resume = new URL('/resume', homepage).href;

test('global sharing uses canonical links, keyboard selection, clipboard feedback, and escape', async ({ page, browserName }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async url => { window.copiedShareUrl = url; } },
    });
  });
  const requests = [];
  page.on('request', request => requests.push(request.url()));
  await page.goto('/resume?tracking=ignored#sample');
  const action = page.getByRole('navigation', { name: 'Primary' }).getByRole('button', { name: 'Share Résumé' });
  await action.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Share My Résumé' });
  await expect(dialog.getByRole('button', { name: 'Close sharing' })).toBeFocused();
  await expect(dialog.getByRole('radio', { name: 'Professional résumé' })).toBeChecked();
  const links = [
    ['LinkedIn', 'www.linkedin.com', 'url'],
    ['X', 'twitter.com', 'url'],
    ['Facebook', 'www.facebook.com', 'u'],
    ['Reddit', 'www.reddit.com', 'url'],
    ['WhatsApp', 'wa.me', 'text'],
  ];
  for (const [platform, host, parameter] of links) {
    const href = await dialog.getByRole('link', { name: `Share on ${platform}`, exact: true }).getAttribute('href');
    const url = new URL(href);
    expect(url.hostname).toBe(host);
    expect(url.searchParams.get(parameter)).toMatch(new RegExp(`${resume}$`));
  }
  await expect(dialog.getByRole('link', { name: 'Share by email' })).toHaveAttribute('href', /^mailto:/);
  await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab');
  await expect(dialog.getByRole('radio', { name: 'Professional résumé' })).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(dialog.getByRole('radio', { name: 'Interactive experience' })).toBeChecked();
  await dialog.getByRole('button', { name: 'Copy link' }).click();
  await expect(dialog.getByRole('status')).toHaveText('Link copied');
  expect(await page.evaluate(() => window.copiedShareUrl)).toBe(homepage);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(action).toBeFocused();
  expect(requests.some(url => /phaser|GameContainer/.test(url))).toBe(false);
});

test('résumé sharing keeps both downloads and exposes the URL when clipboard access fails', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async () => { throw new Error('Clipboard blocked'); } },
    });
  });
  await page.goto('/resume');
  const controls = page.getByRole('group', { name: 'Résumé downloads and sharing' });
  await expect(controls.getByRole('link', { name: /PDF/ })).toHaveAttribute('download', /\.pdf$/);
  await expect(controls.getByRole('link', { name: /DOCX/ })).toHaveAttribute('download', /\.docx$/);
  await controls.getByRole('button', { name: 'Share Résumé' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Copy link' }).click();
  await expect(dialog.getByRole('status')).toHaveText('Copy the link from the field below.');
  const manualLink = dialog.getByRole('textbox', { name: 'Link to copy' });
  await expect(manualLink).toHaveValue(resume);
  await expect(manualLink).toBeFocused();
  await dialog.getByRole('radio', { name: 'Interactive experience' }).check();
  await expect(manualLink).toHaveCount(0);
});

test('the mobile header uses native sharing and recovers from dismissal', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Uses a coarse pointer');
  await page.addInitScript(() => {
    window.shareInvocations = [];
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async data => {
        window.shareInvocations.push(data);
        if (window.shareInvocations.length > 1) throw new DOMException('Dismissed', 'AbortError');
      },
    });
  });
  await page.goto('/resume');
  const nav = page.getByRole('navigation', { name: 'Primary' });
  const share = nav.getByRole('button', { name: 'Share Résumé' });
  await expect(nav.getByRole('button', { name: 'Menu' })).toBeVisible();
  await expect(share).toBeVisible();
  await share.tap();
  await expect.poll(() => page.evaluate(() => window.shareInvocations[0]?.url)).toBe(resume);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await share.tap();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('radio', { name: 'Professional résumé' })).toBeChecked();
  await expect(dialog.getByRole('button', { name: 'Share via device' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Share via device' }).tap();
  await expect(dialog.getByRole('status')).toHaveText('Choose a sharing option below.');
  await expect(dialog.getByRole('link', { name: 'Share on WhatsApp' })).toBeVisible();
});

test('epilogue shares the homepage and opens the existing story and quest', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mockGameApi(page);
  await observeExperiences(page);
  await page.goto('/');
  const epilogue = page.locator('.portfolio-epilogue');
  const invitation = epilogue.locator('.epilogue-invitation');
  await expect(invitation.getByRole('heading', { name: 'Begin the Quest', exact: true })).toBeVisible();
  await expect(invitation.getByText('Explore the interactive résumé, recover the lost codices and reclaim the Golden Résumé.', { exact: true })).toBeVisible();
  const sharing = epilogue.getByRole('region', { name: 'Pass the Story Onward' });
  await expect(sharing.getByRole('radio', { name: 'Interactive experience' })).toBeChecked();
  const story = epilogue.getByText('Read the Full Story', { exact: true });
  await story.focus();
  await page.keyboard.press('Enter');
  await expect(epilogue.getByRole('heading', { name: 'Chapter VII · Enter the Game' })).toBeVisible();
  await expect(story).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(epilogue.getByRole('heading', { name: 'Chapter VII · Enter the Game' })).toBeHidden();
  await expect(epilogue.getByRole('link', { name: 'Hall of Fame' })).toHaveAttribute('href', '/hall-of-fame');
  await expect(page.getByRole('contentinfo').getByRole('link', { name: 'Phaser 4' })).toHaveAttribute('href', 'https://phaser.io');
  expect(await page.evaluate(() => window.__gameBoots)).toBeUndefined();
  await invitation.getByRole('button', { name: 'Play Game', exact: true }).click();
  await expect(page.locator('.objective-screen, .mobile-rotate-prompt')).toBeVisible({ timeout: 20000 });
});

for (const verified of [true, false]) {
  test(`victory sharing ${verified ? 'uses verified results without player details' : 'stays hidden when verification fails'}`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'Exercises the completion integration on desktop');
    await mockGameApi(page);
    await observeExperiences(page);
    await page.route('**/api/high-scores/session/local-test-session', route =>
      route.fulfill(verified ? { json: { success: true } } : { status: 422, json: {
        success: false, message: 'Run could not be verified',
      } }));
    await page.goto('/');
    await page.getByRole('navigation', { name: 'Primary' }).getByRole('button', { name: 'Play Game' }).click();
    await page.getByRole('button', { name: 'Begin Journey' }).click();
    await page.waitForFunction(() => window.__testGame?.scene.keys.Level1?.isGameActive);
    const report = page.waitForResponse('**/api/high-scores/session/local-test-session');
    // Exercise the victory UI and verification contract without replaying the full boss endurance suite.
    await page.evaluate(async () => {
      const { eventBridge } = await import('/src/game/events.js');
      eventBridge.emit('quest:complete', { completion_time_ms: 10000, codexes_collected: 18, total_codexes: 18, score: 9000 });
    });
    await report;
    await expect(page.getByRole('heading', { name: 'The Golden Résumé Reclaimed' })).toBeVisible();
    const share = page.getByRole('button', { name: 'Share Achievement' });
    if (!verified) {
      await expect(share).toHaveCount(0);
      return;
    }
    await exitFullscreenQuest(page);
    await share.click();
    const dialog = page.getByRole('dialog', { name: 'Share Achievement' });
    await expect(dialog).toContainText('Recovered all 18 codices.');
    await expect(dialog).not.toContainText('9000');
    await expect(dialog).not.toContainText('Hall of Fame at');
    await page.keyboard.press('Escape');
    await page.getByLabel('Display name').fill('Private Test Warrior');
    await page.getByLabel('Location', { exact: true }).fill('Private Test Location');
    await page.getByRole('button', { name: 'Record My Run' }).click();
    await expect(page.getByText(/Rank #1 ·/)).toBeVisible();
    await share.click();
    await expect(dialog).toContainText('Entered the Samurai Greg Hall of Fame at #1.');
    await expect(dialog).not.toContainText('Private Test');
    const x = new URL(await dialog.getByRole('link', { name: 'Share on X', exact: true }).getAttribute('href'));
    expect(x.searchParams.get('url')).toBe(homepage);
    expect(x.searchParams.get('text')).not.toContain('Private Test');
  });
}
