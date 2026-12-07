export const GAME_VERSION = import.meta.env.VITE_GAME_VERSION || '1.0.0';
export const HIGH_SCORES_ENDPOINT = import.meta.env.VITE_HIGH_SCORES_API_URL || '/api/high-scores';
export const HIGH_SCORES_SESSION_ENDPOINT = `${HIGH_SCORES_ENDPOINT.replace(/\/+$/, '')}/session`;

const completionDate = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});

export function formatCompletionDate(value) {
  return value ? completionDate.format(new Date(value)) : '—';
}

export function formatCodices(score) {
  return score.codexes_collected != null && score.total_codexes > 0
    ? `${score.codexes_collected}/${score.total_codexes}`
    : '—';
}

export function formatCompletionTime(milliseconds = 0) {
  const safeMilliseconds = Math.max(0, Number(milliseconds) || 0);
  const totalCentiseconds = Math.floor(safeMilliseconds / 10);
  const centiseconds = totalCentiseconds % 100;
  const totalSeconds = Math.floor(totalCentiseconds / 100);
  const seconds = totalSeconds % 60;
  const minutes = Math.floor(totalSeconds / 60);

  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${String(centiseconds).padStart(2, '0')}`;
}

export function getProvisionalRank(scores = [], completionTimeMs) {
  const realScores = scores.filter(score => !score.is_placeholder && Number.isFinite(score.completion_time_ms));

  return realScores.filter(score => score.completion_time_ms <= completionTimeMs).length + 1;
}

export function qualifiesForLeaderboard(scores = [], completionTimeMs, limit = 25) {
  const realScores = scores.filter(score => !score.is_placeholder && Number.isFinite(score.completion_time_ms));

  if (realScores.length < limit) {
    return true;
  }

  const cutoff = realScores[limit - 1];

  return cutoff ? completionTimeMs < cutoff.completion_time_ms : true;
}

async function parseJsonResponse(response) {
  const contentType = response.headers.get('content-type') || '';
  const payload = await response.json().catch(() => null);

  if (!response.ok || payload?.success === false || !payload) {
    const responseLooksLikeHtml = contentType.includes('text/html');
    const message = responseLooksLikeHtml
      ? 'The Hall of Fame endpoint returned HTML instead of an API response.'
      : payload?.message
        || `The Hall of Fame service returned an unexpected response (status ${response.status}).`;

    const error = new Error(message);
    error.status = response.status;
    error.errors = payload?.errors || {};
    throw error;
  }

  return payload;
}

export async function fetchHighScores(signal) {
  const response = await fetch(HIGH_SCORES_ENDPOINT, {
    cache: 'no-store',
    signal,
    headers: {
      Accept: 'application/json',
    },
  });

  const payload = await parseJsonResponse(response);
  if (!Array.isArray(payload.scores)) {
    throw new Error('The Hall of Fame rankings are unavailable.');
  }
  return payload;
}

export async function fetchChronicle(page, signal, deviceType) {
  const url = new URL(HIGH_SCORES_ENDPOINT, window.location.origin);
  url.searchParams.set('view', 'chronicle');
  url.searchParams.set('page', page);
  if (deviceType) url.searchParams.set('device_type', deviceType);

  const response = await fetch(url, { cache: 'no-store', headers: { Accept: 'application/json' }, signal });
  const payload = await parseJsonResponse(response);

  if (!Array.isArray(payload.scores) || (page === 1 && !payload.statistics)) {
    throw new Error('The Hall of Fame archive is unavailable.');
  }

  return payload;
}

export async function createHighScoreSession() {
  const response = await fetch(HIGH_SCORES_SESSION_ENDPOINT, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
    },
  });

  return parseJsonResponse(response);
}

export async function reportHighScoreSessionProgress({
  sessionId,
  submissionToken,
  eventType,
  codexesCollected,
  totalCodexes,
  deathCount,
}) {
  const response = await fetch(`${HIGH_SCORES_SESSION_ENDPOINT}/${encodeURIComponent(sessionId)}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      submission_token: submissionToken,
      event_type: eventType,
      codexes_collected: codexesCollected,
      total_codexes: totalCodexes,
      death_count: deathCount,
    }),
  });

  return parseJsonResponse(response);
}

export async function submitHighScore({
  sessionId,
  submissionToken,
  playerName,
  location,
  completionTimeMs,
  deviceType,
  deathCount,
  codexesCollected,
  totalCodexes,
  gameVersion = GAME_VERSION,
}) {
  const response = await fetch(HIGH_SCORES_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      session_id: sessionId,
      submission_token: submissionToken,
      player_name: playerName,
      location,
      completion_time_ms: completionTimeMs,
      device_type: deviceType,
      death_count: deathCount,
      codexes_collected: codexesCollected,
      total_codexes: totalCodexes,
      game_version: gameVersion,
    }),
  });

  return parseJsonResponse(response);
}
