import process from 'node:process';
import { expect, test } from '@playwright/test';

const origin = 'https://rzeczko.com';
const indexable = ['/', '/resume', '/press', '/hall-of-fame', '/contact', '/privacy'];

test.use({ javaScriptEnabled: false });

test('indexable pages have complete initial metadata, navigation and meaningful headings', async ({ page }) => {
  const titles = new Set();
  const descriptions = new Set();
  for (const route of indexable) {
    expect((await page.goto(route)).status()).toBe(200);
    titles.add(await page.title());
    descriptions.add(await page.locator('meta[name="description"]').getAttribute('content'));
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /^index,/);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', origin + route);
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', origin + route);
    for (const property of ['title', 'description', 'image', 'image:alt', 'type', 'site_name']) {
      await expect(page.locator(`meta[property="og:${property}"]`)).toHaveAttribute('content', /\S/);
    }
    for (const name of ['card', 'title', 'description', 'image', 'image:alt']) {
      await expect(page.locator(`meta[name="twitter:${name}"]`)).toHaveAttribute('content', /\S/);
    }
    const image = new URL(await page.locator('meta[property="og:image"]').getAttribute('content'));
    expect(image.origin).toBe(origin);
    expect((await page.request.get(image.pathname)).headers()['content-type']).toMatch(/image\/jpeg/);
    const markup = await page.locator('script[type="application/ld+json"]').textContent();
    expect(markup).not.toMatch(/"(?:ip_address|ip_hash|user_agent_hash)"/);
    const data = JSON.parse(markup);
    expect(data['@context']).toBe('https://schema.org');
    expect(data['@graph'].find(node => node['@type'] === 'Person')['@id']).toBe(`${origin}/#person`);
    expect(data['@graph'].find(node => node['@id'] === `${origin + route}#webpage`).url).toBe(origin + route);
    if (route === '/resume') {
      expect(data['@graph']).toContainEqual(expect.objectContaining({ '@type': 'ProfilePage' }));
    }
    const main = page.getByRole('main');
    await expect(main.getByRole('heading', { level: 1 })).toHaveCount(1);
    const links = await page.getByRole('navigation', { name: 'Primary' }).getByRole('link')
      .evaluateAll(nodes => nodes.map(link => link.getAttribute('href')));
    expect(links).toEqual(expect.arrayContaining(indexable));
    for (const href of links) expect((await page.request.head(href)).ok()).toBe(true);
  }
  expect(titles.size).toBe(indexable.length);
  expect(descriptions.size).toBe(indexable.length);
});

test('sitemap, robots, legacy gateway, transcript and downloads agree with the public pages', async ({ page, request }) => {
  const robots = await request.get('/robots.txt');
  expect(robots.ok()).toBe(true);
  expect(await robots.text()).toContain(`Sitemap: ${origin}/sitemap.xml`);
  const sitemap = await request.get('/sitemap.xml');
  expect(sitemap.ok()).toBe(true);
  expect(sitemap.headers()['content-type']).toMatch(/xml/);
  const xml = await sitemap.text();
  const urls = await page.evaluate(xml => {
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    return Array.from(doc.getElementsByTagNameNS('http://www.sitemaps.org/schemas/sitemap/0.9', 'loc'), node => node.textContent);
  }, xml);
  expect(urls.sort()).toEqual(indexable.map(path => origin + path).sort());

  expect((await page.goto('/home')).status()).toBe(200);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /^noindex,/);
  await page.goto('/');
  await expect(page.locator('#story-transcript').getByRole('heading', { level: 2 })).toHaveCount(7);
  await expect(page.locator('#quest-section').getByRole('heading')).toBeVisible();
  await page.goto('/resume');
  await expect(page.getByRole('heading', { name: 'Professional Experience' })).toBeVisible();
  for (const [format, mime] of [['PDF', /application\/pdf/], ['DOCX', /application\/vnd.openxmlformats-officedocument.wordprocessingml.document/]]) {
    const href = await page.getByRole('link', { name: `Download ${format} résumé` }).getAttribute('href');
    const response = await request.get(href);
    expect(response.ok()).toBe(true);
    expect(response.headers()['content-type']).toMatch(mime);
    expect((await response.body()).length).toBeGreaterThan(1000);
  }
});

test('Apache redirects public aliases and returns an actual 404 for missing and development pages', async ({ request }) => {
  test.skip(!process.env.SEO_APACHE_BASE_URL, 'Requires an Apache-served build');
  for (const [alias, canonical] of [['/index.html', '/'], ['/RESUME.HTML/', '/resume'], ['/contact/', '/contact'], ['/press.html', '/press'], ['/privacy.html', '/privacy']]) {
    const result = await request.get(alias, { maxRedirects: 0 });
    expect(result.status()).toBe(301);
    expect(new URL(result.headers().location).pathname).toBe(canonical);
  }
  for (const path of ['/missing-seo-test', '/404.html', '/intro-preview', '/resume-review.local', '/chapter-vii-cta.local']) {
    const result = await request.get(path);
    expect(result.status()).toBe(404);
    expect(await result.text()).toContain('Page not found');
  }
  const diagnostic = await request.get('/?questDiagnostics=1');
  expect(diagnostic.headers()['x-robots-tag']).toBe('noindex');
});
