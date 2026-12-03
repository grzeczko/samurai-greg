import { test, expect } from '@playwright/test';

const run = (rank, name = `Warrior ${rank}`) => ({
  id: rank,
  rank,
  player_name: name,
  completion_time_display: '03:20.55',
  completed_at: '2026-11-30T16:00:00Z',
  codexes_collected: 18,
  total_codexes: 18,
});

test('direct visit, rankings, incremental loading, and active navigation', async ({ page }) => {
  const requests = [];
  const literalLocation = '  東京  <img src=x onerror=alert(1)>  ';
  page.on('request', request => requests.push(request.url()));
  await page.route(/\/api\/high-scores\?.*view=chronicle/, route => {
    const pageNumber = new URL(route.request().url()).searchParams.get('page');
    return route.fulfill({ json: pageNumber === '1' ? {
      success: true,
      statistics: { recorded_runs: 26, fastest_time: '03:20.55', perfect_collections: 26 },
      scores: Array.from({ length: 25 }, (_, i) => ({
        ...run(i + 1, i === 0 ? 'W'.repeat(40) : undefined),
        location: i === 0 ? literalLocation : undefined,
      })),
      next_page: 2,
    } : { success: true, scores: [run(26)], next_page: null } });
  });
  await page.goto('/hall-of-fame#run-2');
  await expect(page.getByRole('heading', { name: 'Hall of Fame', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'The Highest Honors' })).toBeVisible();
  const firstLocation = page.locator('.chronicle-spotlight--1 .chronicle-location');
  await expect(firstLocation).toBeVisible();
  expect(await firstLocation.textContent()).toBe(literalLocation);
  await expect(page.locator('.chronicle-spotlight--1 img, #run-1 img')).toHaveCount(0);
  await expect(page.getByRole('row').nth(2)).toHaveClass('chronicle-table__highlight');
  const menu = page.getByRole('button', { name: 'Menu', exact: true });
  if (await menu.isVisible()) await menu.click();
  await expect(page.getByRole('link', { name: 'Hall of Fame', exact: true })).toHaveAttribute('aria-current', 'page');
  if (await menu.isVisible()) await menu.click();
  await page.getByRole('button', { name: 'Load more rankings' }).click();
  await expect(page.getByRole('row', { name: /Warrior 26/ })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Begin your quest' })).toHaveAttribute('href', '/#quest-section');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(await page.evaluate(() => innerWidth));
  expect(requests.some(url => /GameContainer|ParallaxExperience|phaser\.js/.test(url))).toBe(false);
});

test('winner locations appear in the podium and responsive rankings', async ({ page, isMobile, browserName }, testInfo) => {
  const scores = [
    { ...run(1, 'Crimson Ronin'), location: 'Kyoto, Japan' },
    { ...run(2, 'Silver Crane'), location: 'Nashville, Tennessee' },
    { ...run(3, 'Ember Blade'), location: 'São Paulo, Brazil' },
    { ...run(4, 'Quiet Wind'), location: '' },
    { ...run(5, 'Moonlit Fox'), location: 'Montréal, Québec' },
  ].map((score, index) => ({
    ...score,
    completion_time_display: `0${index + 3}:20.55`,
    codexes_collected: index === 4 ? 17 : 18,
  }));
  await page.route(/\/api\/high-scores\?.*view=chronicle/, route => route.fulfill({ json: {
    success: true,
    statistics: { recorded_runs: scores.length, fastest_time: '03:20.55', perfect_collections: 4 },
    scores,
    next_page: null,
  } }));

  await page.goto('/hall-of-fame');
  for (const score of scores.slice(0, 3)) {
    const card = page.locator(`.chronicle-spotlight--${score.rank}`);
    await expect(card.getByRole('heading')).toHaveText(score.player_name);
    await expect(card.getByText(score.location, { exact: true })).toBeVisible();
  }

  const firstRow = page.locator('#run-1');
  const locationHeader = page.getByRole('columnheader', { name: 'Location', includeHidden: true });
  const mobileLocation = firstRow.getByRole('rowheader').getByText(scores[0].location, { exact: true });
  if (isMobile) {
    await expect(locationHeader).toBeHidden();
    await expect(mobileLocation).toBeVisible();
    await expect(page.locator('#run-4 .chronicle-location--mobile')).toHaveCount(0);
  } else {
    await expect(locationHeader).toBeVisible();
    await expect(firstRow.getByRole('cell', { name: scores[0].location })).toBeVisible();
    await expect(mobileLocation).toBeHidden();
    await expect(page.locator('#run-4').getByRole('cell', { name: '—' })).toBeVisible();
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(await page.evaluate(() => innerWidth));

  if (isMobile || browserName === 'chromium') {
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({
      path: testInfo.outputPath(isMobile ? 'hall-of-fame-mobile.png' : 'hall-of-fame-desktop.png'),
      fullPage: true,
      animations: 'disabled',
      scale: 'css',
    });
  }
});

test('failed archive can be retried and an empty archive renders without placeholders', async ({ page }) => {
  let fail = true;
  await page.route(/\/api\/high-scores\?.*view=chronicle/, route => {
    if (fail) {
      return route.fulfill({ status: 503, json: { success: false } });
    }
    return route.fulfill({ json: {
      success: true,
      statistics: { recorded_runs: 0, fastest_time: null, perfect_collections: 0 },
      scores: [],
      next_page: null,
    } });
  });
  await page.goto('/hall-of-fame');
  await expect(page.getByRole('alert')).toHaveText('The rankings could not be loaded.');
  fail = false;
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByText('The chronicle awaits its first recorded warrior.')).toBeVisible();
  await expect(page.getByRole('table')).toHaveCount(0);
});
