import process from 'node:process';
import { test, expect } from '@playwright/test';

const professionalTitle = 'Principal Software Architect & Engineer';
const homepageTitle = 'Gregory Rzeczko — Principal Software Architect & Engineer';
const homepageTitleHtml = homepageTitle.replace('&', '&amp;');
const resumeTitle = 'Gregory W. Rzeczko — Professional Résumé';

test('production flag, navigation, metadata, downloads and playable fallback', async ({ page }) => {
  const enabled = process.env.VITE_PARALLAX_INTRO === 'true';
  await page.route('**/api/**', route => route.fulfill({ json: { data: [] } }));
  const scripts = []; page.on('request', request => { if (request.resourceType() === 'script') scripts.push(request.url()); });
  const soundtrackRequests = [];
  page.on('request', request => {
    if (/\/(?:djovan-bamboo-wind|alexgrohl-dark-mystery|tokyorifft-code-of-the-samurai)[^/]*\.mp3$/.test(request.url())) soundtrackRequests.push(request.url());
  });
  await page.goto('/');
  await expect(page.locator('.sg-parallax')).toHaveCount(enabled ? 1 : 0);
  const audio = page.getByRole('button', { name: 'Background audio' });
  await expect(audio).toHaveCount(enabled ? 1 : 0);
  expect(soundtrackRequests).toEqual([]);
  await expect(page.getByRole('heading', { name: 'SAMURAI GREG', exact: true, level: 1 })).toBeVisible();
  await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', 'https://rzeczko.com/');
  await expect(page).toHaveTitle(homepageTitle);
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', homepageTitle);
  await expect(page.locator('meta[name="twitter:title"]')).toHaveAttribute('content', homepageTitle);
  const structuredData = page.locator('script[type="application/ld+json"]');
  await expect(structuredData).not.toBeEmpty();
  expect(JSON.parse(await structuredData.textContent())['@graph'].find(node => node['@type'] === 'Person').jobTitle)
    .toBe(professionalTitle);
  const html = await (await page.request.get('/')).text();
  expect(html).toContain(`<title>${homepageTitleHtml}</title>`);
  expect(html).toContain('<p>Gregory Rzeczko · Principal Software Architect &amp; Engineer</p>');
  expect(html).toContain('Chapter VII · Enter the Game');
  expect(html).toContain('Every legend begins with a single line of code.');
  for (const link of await page.locator('a[download]').all()) expect((await page.request.get(await link.getAttribute('href'))).ok()).toBe(true);
  if (enabled) {
    await expect(page.locator('#phaser-container canvas')).toHaveCount(0);
    const featured = page.getByRole('region', { name: 'Featured In' });
    await expect(featured.getByRole('link', { name: 'Read the Feature' })).toHaveAttribute('href', /phaser\.io\/news\//);
    await expect(featured.getByRole('link', { name: 'View Press & Recognition' })).toHaveAttribute('href', '/press');
    expect(scripts.some(url => /GameContainer-/.test(url))).toBe(false);
    await audio.click();
    await expect(audio).toHaveAttribute('aria-pressed', 'true', { timeout: 15_000 });
    // The preference updates before the browser dispatches the media request.
    await expect.poll(() => soundtrackRequests.some(url => url.includes('bamboo-wind'))).toBe(true);
    expect(soundtrackRequests.every(url => url.includes('bamboo-wind'))).toBe(true);
    await page.getByRole('navigation', { name: 'Primary', exact: true }).getByRole('button', { name: 'Play Game' }).click();
    await expect(audio).toHaveCount(0);
    await expect(page.locator('.objective-screen')).toBeVisible();
    await page.getByRole('button', { name: 'Close fullscreen and return to inline game' }).click();
  }
  await expect(page.locator('#phaser-container canvas')).toBeVisible();
  expect(await page.evaluate(() => '__intro' in window || '__qaIntro' in window)).toBe(false);
  await page.getByRole('navigation', { name: 'Primary', exact: true }).locator('a[href="/resume"]').click();
  await expect(page).toHaveURL(/\/resume$/);
  await page.reload();
  await expect(page).toHaveTitle(resumeTitle);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Gregory W. Rzeczko');
  await expect(page.getByRole('region', { name: 'Professional Summary' })).toContainText(professionalTitle);
  await expect(page.getByRole('main').getByRole('link', { name: /Back to Resume Quest|Contact Me/ })).toHaveCount(0);
  await expect(page.getByRole('group', { name: 'Résumé downloads and sharing' }).getByRole('link')).toHaveCount(2);
  await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', 'https://rzeczko.com/resume');
  await page.goto('/contact');
  await expect(page.getByRole('heading', { name: "Let's Connect", level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Architecture & Engineering' })).toBeVisible();
  await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', 'https://rzeczko.com/contact');

  for (const [path, type] of [['/robots.txt', /text\/plain/], ['/sitemap.xml', /xml/], ['/site.webmanifest', /json/], ['/samurai-greg-social.jpg', /image\/jpeg/], ['/gregory-rzeczko-resume-social.jpg', /image\/jpeg/]]) {
    const response = await page.request.get(path);
    expect(response.ok()).toBe(true);
    expect(response.headers()['content-type']).toMatch(type);
  }
});

test('cross-route Play Game opens the production quest after the lazy homepage loads', async ({ page }) => {
  test.skip(process.env.VITE_PARALLAX_INTRO !== 'true', 'Requires the cinematic build');
  await page.route('**/api/**', route => route.fulfill({ json: { data: [] } }));
  await page.goto('/resume');
  await page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'Play Game' }).click();
  await expect(page).toHaveURL(/\/#quest-section$/);
  await expect(page.locator('.objective-screen')).toBeVisible({ timeout: 15_000 });
});

test('press reloads with its own crawler metadata and no game resources', async ({ page }) => {
  const response = await page.request.get('/press');
  const html = await response.text();
  expect(response.ok()).toBe(true);
  expect(html).toContain('<title>Gregory Rzeczko &amp; Samurai Greg — Press &amp; Recognition</title>');
  expect(html).toContain('property="og:url" content="https://rzeczko.com/press"');
  expect(html).toContain('name="twitter:title" content="Gregory Rzeczko &amp; Samurai Greg — Press &amp; Recognition"');
  expect(await (await page.request.get('/sitemap.xml')).text()).toContain('https://rzeczko.com/press');
  await page.goto('/');
  await page.getByRole('navigation', { name: 'Primary', exact: true }).getByRole('link', { name: 'Press & Recognition' }).click();
  await expect(page).toHaveURL(/\/press$/);
  const scripts = [];
  page.on('request', req => { if (req.resourceType() === 'script') scripts.push(req.url()); });
  await page.goto('/press');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Press & Recognition', level: 1 })).toBeVisible();
  await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', 'https://rzeczko.com/press');
  await expect(page.locator('canvas')).toHaveCount(0);
  expect(scripts.some(url => /GameContainer-|ParallaxExperience-/.test(url))).toBe(false);
});

test('homepage and résumé return distinct social metadata before JavaScript', async ({ request }) => {
  for (const [route, title, image] of [
    ['/', homepageTitle, 'samurai-greg-social.jpg'],
    ['/resume', resumeTitle, 'gregory-rzeczko-resume-social.jpg'],
  ]) {
    const response = await request.get(route, { headers: { 'User-Agent': 'Twitterbot/1.0' } });
    expect(response.ok()).toBe(true);
    const html = await response.text();
    const canonical = `https://rzeczko.com${route}`;
    expect(html).toContain(`<title>${title.replace('&', '&amp;')}</title>`);
    expect(html).toContain(`rel="canonical" href="${canonical}"`);
    expect(html).toContain(`property="og:url" content="${canonical}"`);
    expect(html).toContain(`property="og:image" content="https://rzeczko.com/${image}"`);
    expect(html).toContain(`name="twitter:image" content="https://rzeczko.com/${image}"`);
    expect(html).toContain('property="og:image:width" content="1200"');
    expect(html).toContain('property="og:image:height" content="630"');
    expect(html).toMatch(/property="og:image:alt" content="[^"]+"/);
    expect(html).toMatch(/name="twitter:image:alt" content="[^"]+"/);
  }
});
