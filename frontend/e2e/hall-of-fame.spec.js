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
    { ...run(1, 'Crimson Ronin'), location: 'Kyoto, Japan', device_type: 'desktop' },
    { ...run(2, 'Silver Crane'), location: 'Nashville, Tennessee', device_type: 'mobile' },
    { ...run(3, 'Ember Blade'), location: 'São Paulo, Brazil', device_type: 'tablet' },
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
  for (const [i, score] of scores.slice(0, 3).entries()) {
    const card = page.locator(`.chronicle-spotlight--${score.rank}`);
    await expect(card.getByRole('heading')).toHaveText(score.player_name);
    await expect(card.getByText(score.location, { exact: true })).toBeVisible();
    await expect(card.getByText(['Desktop', 'Mobile', 'Tablet'][i], { exact: true })).toBeVisible();
  }

  const firstRow = page.locator('#run-1');
  const locationHeader = page.getByRole('columnheader', { name: 'Location', includeHidden: true });
  const deviceHeader = page.getByRole('columnheader', { name: 'Device', includeHidden: true });
  const mobileLocation = firstRow.getByRole('rowheader').getByText(scores[0].location, { exact: true });
  if (isMobile) {
    await expect(locationHeader).toBeHidden();
    await expect(deviceHeader).toBeHidden();
    await expect(firstRow.getByRole('rowheader').getByText('Desktop', { exact: true })).toBeVisible();
    await expect(mobileLocation).toBeVisible();
    await expect(page.locator('#run-4 .chronicle-location--mobile')).toHaveCount(0);
  } else {
    await expect(locationHeader).toBeVisible();
    await expect(deviceHeader).toBeVisible();
    await expect(firstRow.getByRole('cell', { name: 'Desktop', exact: true })).toBeVisible();
    await expect(firstRow.getByRole('cell', { name: scores[0].location })).toBeVisible();
    await expect(mobileLocation).toBeHidden();
    await expect(page.locator('#run-4').getByRole('cell', { name: '—' })).toBeVisible();
  }
  await expect(page.locator('#run-4 .score-device:visible')).toHaveText('Unknown');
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
  if (isMobile) {
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(page.locator('#run-1 .score-device:visible')).toHaveText('Desktop');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(await page.evaluate(() => innerWidth));
    await page.screenshot({
      path: testInfo.outputPath('hall-of-fame-mobile-landscape.png'),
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

test('device filters synchronize the podium, ranks, statistics, and pagination', async ({ page }) => {
  const desktop = { ...run(1, 'Cedar Blade'), device_type: 'desktop' };
  const mobile = { ...run(2, 'Silver Crane'), device_type: 'mobile' };
  const nextMobile = { ...run(27, 'Quiet Wind'), device_type: 'mobile' };
  const requested = [];
  await page.route(/\/api\/high-scores\?.*view=chronicle/, route => {
    const query = new URL(route.request().url()).searchParams;
    const device = query.get('device_type');
    const pageNumber = query.get('page');
    requested.push([device, pageNumber]);
    if (pageNumber === '2') return route.fulfill({ json: { success: true, scores: [{ ...nextMobile, rank: 26 }], next_page: null } });

    const scores = device === 'mobile'
      ? [mobile, ...Array.from({ length: 24 }, (_, i) => ({ ...run(i + 3), device_type: 'mobile' }))]
        .map((score, i) => ({ ...score, rank: i + 1 }))
      : device === 'desktop' ? [desktop] : [desktop, mobile];
    return route.fulfill({ json: {
      success: true,
      statistics: { recorded_runs: device === 'mobile' ? 26 : scores.length, fastest_time: '03:20.55', perfect_collections: scores.length },
      scores,
      next_page: device === 'mobile' ? 2 : null,
    } });
  });

  await page.goto('/hall-of-fame');
  const podium = page.locator('.chronicle-spotlights');
  const stats = page.getByRole('definition').first();
  const filter = name => page.getByRole('button', { name, exact: true });
  await expect(filter('All Devices')).toHaveAttribute('aria-pressed', 'true');
  await expect(podium.getByRole('heading').first()).toHaveText('Cedar Blade');
  await expect(stats).toHaveText('2');

  await filter('Mobile').click();
  await expect(page).toHaveURL(/\?device=mobile$/);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/hall-of-fame$/);
  await expect(page.getByRole('heading', { name: 'Mobile Quest Rankings' })).toBeVisible();
  await expect(podium.getByRole('heading').first()).toHaveText('Silver Crane');
  await expect(page.getByRole('row', { name: /Silver Crane/ }).getByRole('cell', { name: '#1', exact: true })).toBeVisible();
  await expect(page.getByText('Cedar Blade')).toHaveCount(0);
  await expect(stats).toHaveText('26');
  await page.getByRole('button', { name: 'Load more rankings' }).click();
  await expect(page.getByRole('row', { name: /Quiet Wind/ })).toHaveCount(1);
  expect(requested).toContainEqual(['mobile', '2']);

  await filter('Desktop').click();
  await expect(podium.getByRole('heading')).toHaveText(['Cedar Blade']);
  await expect(page.getByRole('table').getByRole('row')).toHaveCount(2);
  expect(requested.at(-1)).toEqual(['desktop', '1']);
  await page.goBack();
  await expect(filter('Mobile')).toHaveAttribute('aria-pressed', 'true');
  await expect(podium.getByRole('heading').first()).toHaveText('Silver Crane');
  await expect(page.getByText('Quiet Wind')).toHaveCount(0);
  await page.reload();
  await expect(filter('Mobile')).toHaveAttribute('aria-pressed', 'true');
});

test('rapid device changes discard stale responses and retry the selected category', async ({ page }) => {
  const desktopPending = Promise.withResolvers();
  const releaseDesktop = Promise.withResolvers();
  const desktopFinished = Promise.withResolvers();
  let failTablet = true;
  await page.route(/\/api\/high-scores\?.*view=chronicle/, async route => {
    const device = new URL(route.request().url()).searchParams.get('device_type');
    if (device === 'desktop') {
      desktopPending.resolve();
      await releaseDesktop.promise;
    }
    if (device === 'tablet' && failTablet) return route.fulfill({ status: 503, json: { success: false } });
    const scores = device === 'tablet' ? [] : [run(1, device === 'desktop' ? 'Stale Desktop' : 'Overall Warrior')];
    await route.fulfill({ json: {
      success: true,
      statistics: { recorded_runs: scores.length, fastest_time: null, perfect_collections: 0 },
      scores,
      next_page: null,
    } }).catch(error => {
      if (device !== 'desktop') throw error;
    });
    if (device === 'desktop') desktopFinished.resolve();
  });

  await page.goto('/hall-of-fame');
  await expect(page.getByRole('heading', { name: 'Overall Warrior' })).toBeVisible();
  await page.getByRole('button', { name: 'Desktop', exact: true }).click();
  await desktopPending.promise;
  await expect(page.getByRole('status')).toHaveText('Loading rankings…');
  await expect(page.getByRole('table')).toHaveCount(0);

  await page.getByRole('button', { name: 'Tablet', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('The rankings could not be loaded.');
  failTablet = false;
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('status')).toHaveText('No recorded runs for Tablet.');
  await expect(page.getByRole('definition')).toHaveText(['0', '—', '0']);
  releaseDesktop.resolve();
  await desktopFinished.promise;
  await expect(page.getByRole('button', { name: 'Tablet', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('Stale Desktop')).toHaveCount(0);
  await expect(page.locator('.chronicle-spotlights, .chronicle-table')).toHaveCount(0);
});
