import { writeFile } from 'node:fs/promises';
import { env } from 'node:process';
import { expect, test as base } from '@playwright/test';
import { beginQuest, exitFullscreenQuest, observeExperiences, gameEntryScene, legacyIntroEnabled } from './helpers/experience.js';
import { openIsolatedLeaderboard } from './helpers/isolated-leaderboard.js';

const test = base.extend({
  isolated: async ({ browserName }, provide, testInfo) => {
    const leaderboard = await openIsolatedLeaderboard(testInfo.outputPath(`database-${browserName}`));
    try {
      await provide(leaderboard);
    } finally {
      await leaderboard.close();
    }
  },
});

test.beforeEach(() => {
  test.skip(env.VICTORY_SQLITE_TESTS !== '1', 'Requires local PHP, SQLite, and backend dependencies');
});

const tableName = 'Samurai Greg Hall of Fame top times';
const completedHeading = 'The Golden Résumé Reclaimed';
const recordedMessage = 'Your legend has been recorded.';
const scoresPath = '/api/high-scores';

function deferred() {
  let release;
  const promise = new Promise(resolve => { release = resolve; });
  return { promise, release };
}

const realScores = payload => payload.scores.filter(score => !score.is_placeholder);

async function readServerRankings(isolated, chronicle = false) {
  const response = await fetch(isolated.url + scoresPath + (chronicle ? '?view=chronicle&page=1' : ''));
  expect(response.ok).toBe(true);
  const payload = await response.json();
  return realScores(payload);
}

async function handleTestApi(page, isolated, intercept = async () => false) {
  const calls = [];
  await page.route('**/api/**', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (!/^\/api\/high-scores(?:\/session(?:\/[a-f0-9-]+)?)?$/.test(url.pathname)) {
      return route.abort();
    }
    const method = request.method();
    const call = { method, path: url.pathname, view: url.searchParams.get('view') };
    calls.push(call);

    const forward = () => route.fetch({ url: `${isolated.url}${url.pathname}${url.search}` });
    if (await intercept({ call, route, forward })) return;
    const response = await forward();
    call.status = response.status();
    if (method === 'POST' && url.pathname === `${scoresPath}/session` && response.ok()) {
      // Bootstrap an aged, real session in the fixture so a leaderboard test
      // can exercise the normal ranked API without waiting several minutes.
      const { session_id: id } = await response.json();
      expect(id).toMatch(/^[a-f0-9-]{36}$/i);
      await isolated.command(`UPDATE high_score_run_sessions SET started_at = datetime('now', '-15 minutes') WHERE public_id = '${id}';`);
    }
    await route.fulfill({ response });
  });
  return calls;
}

async function watchRankedStarts(page) {
  // Fullscreen focus can resume the Phaser scene before the ranked session
  // is ready. The game:start event follows setup of the real server session.
  await page.evaluate(async () => {
    const { eventBridge } = await import('/src/game/events.js');
    window.__leaderboardTestStarts = 0;
    eventBridge.on('game:start', () => { window.__leaderboardTestStarts += 1; });
  });
}

async function finishSampleRun(page, time) {
  await page.evaluate(async completionTime => {
    const { eventBridge } = await import('/src/game/events.js');
    const game = window.__testGame;
    const powerups = game.scene.keys.Level1.levelPowerups;
    eventBridge.emit('collectible:collected', powerups.at(-1), powerups.length);
    eventBridge.emit('quest:boss-defeated', { codexes_collected: powerups.length, total_codexes: powerups.length });
    eventBridge.emit('quest:complete', { completion_time_ms: completionTime, codexes_collected: powerups.length, total_codexes: powerups.length, powerups });
  }, time);
  const victory = page.getByRole('region', { name: completedHeading });
  await expect(victory.getByRole('button', { name: 'Record My Run' })).toBeVisible();
  return victory;
}

async function submit(page, victory, name, location) {
  await victory.getByLabel('Display name').fill(name);
  await victory.getByLabel('Location').fill(location);
  const reply = page.waitForResponse(response =>
    new URL(response.url()).pathname === scoresPath && response.request().method() === 'POST');
  await victory.getByRole('button', { name: 'Record My Run' }).click();
  return (await reply).json();
}

async function expectAuthoritativeRows(victory, records, highlightedId) {
  const board = victory.getByRole('list', { name: tableName });
  await expect(board).toHaveCount(1);
  await expect(board.locator(':scope > li')).toHaveCount(25);
  const rows = board.locator(':scope > li:not(.high-scores-table__row--placeholder)');
  await expect(rows).toHaveCount(records.length);
  expect(await rows.evaluateAll(items => items.map(row => ({
    id: Number(row.dataset.runId),
    rank: Number(row.querySelector('.high-scores-table__rank').textContent.slice(1)),
    name: row.querySelector('.high-scores-table__name bdi').textContent,
  })))).toEqual(records.map(({ id, rank, player_name }) => ({ id, rank, name: player_name })));
  expect(new Set(records.map(score => score.id)).size).toBe(records.length);
  const highlighted = board.locator('.high-scores-table__row--recorded');
  await expect(highlighted).toHaveCount(1);
  await expect(highlighted).toHaveAttribute('data-run-id', String(highlightedId));
  const deviceLabels = { desktop: 'Desktop', mobile: 'Mobile', tablet: 'Tablet' };
  const recordedDevice = deviceLabels[records.find(score => score.id === highlightedId)?.device_type] ?? 'Unknown';
  await expect(highlighted.locator('.score-device')).toHaveText(recordedDevice);
  await expect(victory.locator('.victory-success .score-device')).toHaveText(recordedDevice);
}

test('desktop inline replaces the old rows with one authoritative first-place snapshot', async ({ page, context, isolated, isMobile }, testInfo) => {
  test.skip(isMobile, 'Desktop inline coverage');
  const pendingRefresh = deferred();
  const releaseRefresh = deferred();
  let holdNext = false;
  await handleTestApi(page, isolated, async ({ call, route, forward }) => {
    if (!holdNext || call.method !== 'GET' || call.view) return false;
    holdNext = false;
    const response = await forward();
    pendingRefresh.release();
    await releaseRefresh.promise;
    await route.fulfill({ response });
    return true;
  });
  await observeExperiences(page);
  await page.goto('/');
  await watchRankedStarts(page);
  await beginQuest(page);
  await page.waitForFunction(() => window.__leaderboardTestStarts === 1);
  await exitFullscreenQuest(page);
  // Simulate the client changing its device reporting after the ranked start.
  // The HTTP User-Agent stays intact for server-side session verification.
  await page.evaluate(() => Object.defineProperty(navigator, 'userAgent', { value: 'iPhone' }));
  const initial = await readServerRankings(isolated);
  expect(initial.map(score => score.id)).toEqual([9, 10]);
  const victory = await finishSampleRun(page, 83370);
  holdNext = true;
  const saved = await submit(page, victory, 'Sample Ronin', 'Moon Gate');
  expect(saved).toMatchObject({ accepted: true, rank: 1, score: { id: 13, device_type: 'desktop' } });
  await expect(victory.getByText(recordedMessage)).toBeVisible();
  await pendingRefresh.promise;
  expect.soft(await victory.getByRole('list', { name: tableName }).count(), 'Old ranks must not show while the new snapshot loads').toBe(0);
  releaseRefresh.release();

  const authoritative = await readServerRankings(isolated);
  expect(authoritative.map(({ id, rank }) => [id, rank])).toEqual([[13, 1], [9, 2], [10, 3]]);
  const board = victory.getByRole('list', { name: tableName });
  await expect(board.getByText('Sample Ronin', { exact: true })).toBeVisible();
  await board.evaluate(element => {
    const screen = element.closest('.victory');
    screen.scrollTop += element.getBoundingClientRect().top - screen.getBoundingClientRect().top - 16;
  });
  await page.screenshot({ path: testInfo.outputPath('rankings-after-record.png') });
  await writeFile(testInfo.outputPath('rankings-after-record.json'), JSON.stringify({
    authoritative: authoritative.map(({ id, rank, player_name, completion_time_display }) => ({ id, rank, player_name, completion_time_display })),
    rendered: await board.locator('li:not(.high-scores-table__row--placeholder)').evaluateAll(rows => rows.map(row => ({
      rank: row.querySelector('.high-scores-table__rank').textContent,
      name: row.querySelector('.high-scores-table__name bdi').textContent,
      time: row.querySelector('.high-scores-table__time').textContent,
    }))),
  }, null, 2));
  await expectAuthoritativeRows(victory, authoritative, 13);

  const standalone = await context.newPage();
  await handleTestApi(standalone, isolated);
  await standalone.goto('/hall-of-fame#run-13');
  const chronicle = await readServerRankings(isolated, true);
  expect(chronicle).toEqual(authoritative);
  const rows = standalone.locator('.chronicle-table tbody tr');
  await expect(rows).toHaveCount(chronicle.length);
  expect(await rows.evaluateAll(elements => elements.map(row => [row.id, row.cells[0].textContent])))
    .toEqual(chronicle.map(score => [`run-${score.id}`, `#${score.rank}`]));
  await expect(standalone.locator('#run-13')).toHaveClass('chronicle-table__highlight');
  await standalone.close();
});

test('desktop fullscreen ignores older ranking responses and refreshes after replay', async ({ page, isolated, isMobile }) => {
  test.skip(isMobile, 'Desktop fullscreen coverage');
  const firstRead = deferred();
  const releaseOld = deferred();
  const oldFinished = deferred();
  let delayNext = false;
  let failNext = false;
  await handleTestApi(page, isolated, async ({ call, route, forward }) => {
    if (call.method !== 'GET' || call.view) return false;
    if (failNext) {
      failNext = false;
      await route.fulfill({ status: 503, json: { success: false, message: 'Temporary rankings outage.' } });
      return true;
    }
    if (!delayNext) return false;
    delayNext = false;
    const response = await forward();
    firstRead.release();
    await releaseOld.promise;
    await route.fulfill({ response }).catch(() => {});
    oldFinished.release();
    return true;
  });
  await observeExperiences(page);
  await page.goto('/');
  await watchRankedStarts(page);
  await beginQuest(page);
  await page.waitForFunction(() => window.__leaderboardTestStarts === 1);
  const victory = await finishSampleRun(page, 300000);
  await expect(page.getByRole('button', { name: 'Exit Full Screen', exact: true })).toBeVisible();
  failNext = true;
  const saved = await submit(page, victory, 'Sample Ronin', 'Moon Gate');
  expect(saved).toMatchObject({ accepted: true, rank: 2, score: { id: 13 } });
  await expect(victory.getByRole('alert')).toHaveText('Temporary rankings outage.');
  await expect(victory.getByRole('button', { name: 'Record My Run' })).toHaveCount(0);
  const refresh = victory.getByRole('button', { name: 'Refresh Rankings' });
  await refresh.click();
  await expectAuthoritativeRows(victory, await readServerRankings(isolated), 13);

  delayNext = true;
  await refresh.click();
  await firstRead.promise;
  await isolated.command(`
    INSERT INTO high_scores (player_name, location, completion_time_ms, completion_time_display, completed_at, device_type,
      codexes_collected, total_codexes, is_verified, is_flagged)
    VALUES ('Parallel Runner', 'East Gate', 90000, '01:30.00', '2026-08-21 12:00:00', 'desktop', 18, 18, 1, 0);
  `);
  await refresh.click();
  const latest = await readServerRankings(isolated);
  await expectAuthoritativeRows(victory, latest, 13);
  await expect(victory.getByText('Rank #3 · 05:00.00', { exact: true })).toBeVisible();
  releaseOld.release();
  await oldFinished.promise;
  await expectAuthoritativeRows(victory, latest, 13);
  await refresh.click();
  await expectAuthoritativeRows(victory, latest, 13);

  await victory.getByRole('button', { name: 'Play Again' }).click();
  await page.waitForFunction(scene => window.__testGame.scene.isActive(scene), gameEntryScene);
  await page.locator('#quest-game').focus();
  if (legacyIntroEnabled) await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Begin Journey' }).click();
  await page.waitForFunction(() => window.__leaderboardTestStarts === 2 && window.__testGame.scene.keys.Level1?.isGameActive);
  const nextVictory = await finishSampleRun(page, 110000);
  const next = await submit(page, nextVictory, 'Sample Ronin', 'Moon Gate');
  expect(next).toMatchObject({ accepted: true, rank: 2 });
  const replayRankings = await readServerRankings(isolated);
  await expectAuthoritativeRows(nextVictory, replayRankings, next.score.id);
  expect(replayRankings.filter(score => score.player_name === 'Sample Ronin' && score.location === 'Moon Gate')).toHaveLength(2);
});

test('mobile retries a failed last-place submission and keeps legitimate matching names', async ({ page, isolated, isMobile }) => {
  test.skip(!isMobile, 'Mobile coverage');
  await page.setViewportSize({ width: 844, height: 390 });
  let failFirst = true;
  const requests = await handleTestApi(page, isolated, async ({ call, route }) => {
    if (!failFirst || call.method !== 'POST' || call.path !== scoresPath) return false;
    failFirst = false;
    await route.fulfill({ status: 503, json: { success: false, message: 'Temporary submission outage.' } });
    return true;
  });
  await observeExperiences(page);
  await page.goto('/');
  await watchRankedStarts(page);
  await beginQuest(page);
  await page.waitForFunction(() => window.__leaderboardTestStarts === 1);
  const victory = await finishSampleRun(page, 530000);
  const failure = await submit(page, victory, 'Cedar', 'North Gate');
  expect(failure.success).toBe(false);
  await expect(victory.getByRole('alert')).toHaveText('Temporary submission outage.');
  expect(await readServerRankings(isolated)).toHaveLength(2);
  await page.setViewportSize({ width: 390, height: 844 });
  const saved = await submit(page, victory, 'Cedar', 'North Gate');
  expect(saved).toMatchObject({ accepted: true, rank: 3, score: { id: 13, device_type: 'mobile' } });
  const authoritative = await readServerRankings(isolated);
  await expectAuthoritativeRows(victory, authoritative, 13);
  expect(authoritative.filter(score => score.player_name === 'Cedar' && score.location === 'North Gate')).toHaveLength(2);
  expect(requests.filter(call => call.method === 'POST' && call.path === scoresPath)).toHaveLength(2);

  await expectAuthoritativeRows(victory, authoritative, 13);
  await victory.getByRole('button', { name: 'Refresh Rankings' }).click();
  await expectAuthoritativeRows(victory, await readServerRankings(isolated), 13);
});
