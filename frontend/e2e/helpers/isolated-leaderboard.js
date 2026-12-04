import { execFile, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { mkdir, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { setTimeout } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execute = promisify(execFile);
const backend = fileURLToPath(new URL('../../../backend/', import.meta.url));

export async function openIsolatedLeaderboard(outputDirectory) {
  await mkdir(outputDirectory, { recursive: true });
  const database = `${outputDirectory}/rankings.sqlite`;
  await writeFile(database, '', { flag: 'wx' });
  const command = (sql) => execute('sqlite3', [database, sql]);

  // Explicit overrides keep the fixture off any configured production DB or cache.
  const env = {
    ...process.env,
    APP_ENV: 'testing',
    APP_DEBUG: 'false',
    APP_KEY: `base64:${randomBytes(32).toString('base64')}`,
    APP_CONFIG_CACHE: `${database}.config`,
    DB_CONNECTION: 'sqlite',
    DB_DATABASE: database,
    DB_URL: '',
    CACHE_STORE: 'database',
    SESSION_DRIVER: 'array',
    LOG_CHANNEL: 'stderr',
    HIGH_SCORE_LIMIT: '25',
    HIGH_SCORE_MIN_TIME_MS: '30000',
    HIGH_SCORE_MAX_TIME_MS: '(null)',
  };
  await execute('php', ['artisan', 'migrate', '--force'], { cwd: backend, env });

  await command(`
    INSERT INTO high_scores (
      id, player_name, location, completion_time_ms, completion_time_display, completed_at, device_type,
      codexes_collected, total_codexes, is_verified, is_flagged
    ) VALUES
      (9, 'Cedar', 'North Gate', 208710, '03:28.71', '2026-07-20 02:00:00', 'desktop', 18, 18, 1, 0),
      (10, 'Reed', 'South Gate', 481800, '08:01.80', '2026-08-20 15:00:00', 'desktop', 18, 18, 1, 0);
    UPDATE sqlite_sequence SET seq = 12 WHERE name = 'high_scores';
  `);

  const socket = createServer().listen(0, '127.0.0.1');
  await once(socket, 'listening');
  const port = socket.address().port;
  await new Promise(resolve => socket.close(resolve));
  const url = `http://127.0.0.1:${port}`;
  const server = spawn('php', ['-S', `127.0.0.1:${port}`, '-t', 'public', 'public/index.php'], {
    cwd: backend, env: { ...env, APP_URL: url }, stdio: 'ignore',
  });

  const close = async () => {
    if (server.exitCode !== null || server.signalCode !== null) return;
    const exited = once(server, 'exit');
    server.kill();
    await exited;
  };

  try {
    for (let attempt = 0; attempt < 30; attempt++) {
      const response = await fetch(`${url}/api/high-scores`).catch(() => null);
      if (response?.ok) {
        await response.body?.cancel();
        return { url, command, close };
      }
      await setTimeout(100);
    }
    throw new Error('The isolated Laravel leaderboard failed to start.');
  } catch (error) {
    await close();
    throw error;
  }
}
