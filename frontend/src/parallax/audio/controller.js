import { AUDIO_PREFERENCE, AUDIO_TIMING, AUDIO_VOLUMES, DARKNESS_CHAPTER, TRACKS } from './config.js';
import { createCinematicEffects } from './effects.js';

// A short PCM silence unlocks the spare Safari element during a gesture without
// requesting the other soundtrack. Safari grants autoplay permission per element.
const SILENT_CLIP = 'data:audio/wav;base64,UklGRiwAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQgAAACAgICAgICAgA==';

export function createBackgroundAudio(onState, {
  createAudio = () => new Audio(),
  document = globalThis.document,
  clock = globalThis,
  primeSpare = globalThis.navigator?.vendor === 'Apple Computer, Inc.',
  allowPreload = false,
} = {}) {
  let wanted = false;
  try { wanted = clock.localStorage.getItem(AUDIO_PREFERENCE) === 'on'; } catch { /* Storage is optional. */ }

  const players = [];
  const effects = createCinematicEffects();
  let chapter = null;
  let ready = false;
  let active = false;
  let inPage = true;
  let disposed = false;
  let nativeVolume = true;
  let frame = null;
  let retryOnGesture = false;
  let lastState;

  const selected = () => {
    if (chapter === DARKNESS_CHAPTER) return TRACKS.darkness;
    return chapter > DARKNESS_CHAPTER ? TRACKS.samurai : TRACKS.bamboo;
  };
  const available = () => ready && active && chapter !== null && inPage && !document.hidden;
  const publish = () => {
    const enabled = players.some(player => player.playing && !player.media.paused && player.gain > 0);
    const visible = ready && active && chapter !== null;
    if (lastState?.enabled !== enabled || lastState?.visible !== visible) {
      lastState = { enabled, visible };
      onState(lastState);
    }
  };
  const persist = () => {
    try { clock.localStorage.setItem(AUDIO_PREFERENCE, wanted ? 'on' : 'off'); } catch { /* Keep the session preference. */ }
  };

  function setGain(player, gain) {
    player.gain = gain;
    if (nativeVolume) player.media.volume = gain;
    else player.media.muted = gain === 0;
  }

  function stop(player) {
    clearPending(player);
    player.playing = false;
    setGain(player, 0);
    player.media.pause();
  }

  function clearPending(player) {
    if (player.pending) clock.clearTimeout(player.pending.timeout);
    player.pending = null;
  }

  function cancelFade() {
    if (frame !== null) clock.cancelAnimationFrame(frame);
    frame = null;
  }

  function fade(to, duration, onFinish) {
    cancelFade();
    const levels = players.map(player => ({
      player, from: player.gain, to: player === to ? AUDIO_VOLUMES.playback : 0,
    }));
    const finish = () => {
      for (const level of levels) {
        if (level.to === 0) stop(level.player);
        else setGain(level.player, level.to);
      }
      publish();
      onFinish?.();
    };
    if (!nativeVolume || levels.every(level => level.from === level.to)) {
      finish();
      return;
    }
    const start = clock.performance.now();
    const tick = now => {
      frame = null;
      const progress = Math.min(1, (now - start) / duration);
      if (progress === 1) {
        finish();
        return;
      }
      const eased = (1 - Math.cos(Math.PI * progress)) / 2;
      for (const level of levels) setGain(level.player, level.from + (level.to - level.from) * eased);
      publish();
      frame = clock.requestAnimationFrame(tick);
    };
    frame = clock.requestAnimationFrame(tick);
  }

  function suspend() {
    cancelFade();
    players.forEach(stop);
    effects.suspend();
    publish();
  }

  function failed(player, error) {
    stop(player);
    if (wanted && player.track === selected() && available()) {
      retryOnGesture = true;
      // Keep the outgoing track audible if the replacement cannot start.
      fade(players.find(other => other.playing), AUDIO_TIMING.toggle);
    }
    if (error?.name !== 'NotAllowedError' && error?.name !== 'AbortError') player.reload = true;
    publish();
  }

  function makePlayer() {
    let media;
    try { media = createAudio(); } catch { return null; }
    if (!players.length) {
      try {
        media.volume = 0;
        nativeVolume = media.volume === 0;
      } catch {
        nativeVolume = false;
      }
    }
    media.preload = 'none';
    const player = { media, track: null, gain: 0, playing: false, pending: null, reload: false };
    setGain(player, 0);
    const interrupted = () => {
      if (player.playing && media.paused) failed(player, { name: 'AbortError' });
    };
    const error = () => {
      if (player.playing || player.pending) failed(player, media.error);
      else player.reload = true;
    };
    media.addEventListener('pause', interrupted);
    media.addEventListener('error', error);
    player.release = () => {
      media.removeEventListener('pause', interrupted);
      media.removeEventListener('error', error);
      stop(player);
      media.removeAttribute('src');
      media.load();
    };
    players.push(player);
    return player;
  }

  function getSpare(exclude) {
    return players.find(player => player !== exclude && !player.playing) ??
      (players.length < 2 ? makePlayer() : null);
  }

  function loadTrack(player, track, preload) {
    if (player.track === track && !player.reload && !player.media.error) return;
    stop(player);
    player.track = track;
    player.reload = false;
    player.media.loop = true;
    player.media.preload = preload;
    player.media.src = track;
  }

  function prime(target) {
    if (!primeSpare || !nativeVolume) return;
    const spare = getSpare(target);
    if (!spare || spare.track !== null || spare.priming || spare.primed) return;
    spare.priming = true;
    spare.media.src = SILENT_CLIP;
    const finish = () => {
      spare.priming = false;
      if (spare.track === null) spare.media.pause();
    };
    Promise.resolve(spare.media.play()).then(() => {
      spare.primed = true;
      finish();
    }, finish);
  }

  function start(duration, gesture = false) {
    if (!wanted || !available()) return;
    if (gesture) effects.unlock();
    const track = selected();
    const target = players.find(player => player.track === track) ??
      (nativeVolume ? getSpare() : players[0]);
    if (!target) {
      if (players.length === 2) {
        // A third track arrived mid-crossfade. Clear the quieter slot before reusing it.
        const [first, second] = players;
        const outgoing = first.gain >= second.gain ? first : second;
        fade(outgoing, AUDIO_TIMING.releasePlayer, () => start(duration));
      } else retryOnGesture = true;
      return;
    }
    for (const player of players) {
      if (player !== target && player.pending) stop(player);
    }
    retryOnGesture = false;

    if (target.track === track && target.playing && !target.media.paused) {
      fade(target, duration);
      return;
    }
    if (target.track === track && target.pending && !gesture) return;
    cancelFade();
    loadTrack(target, track, 'none');
    clearPending(target);
    const request = {};
    target.pending = request;
    const reject = error => {
      if (target.pending === request) failed(target, error);
    };
    request.timeout = clock.setTimeout(() => reject(), AUDIO_TIMING.startTimeout);
    try {
      // Call play before any asynchronous work, while the click still grants activation.
      if (!nativeVolume) target.media.muted = false;
      Promise.resolve(target.media.play()).then(() => {
        if (target.pending !== request) return;
        clearPending(target);
        if (!wanted || !available() || track !== selected()) {
          stop(target);
          return;
        }
        target.playing = !target.media.paused;
        if (target.playing) {
          fade(target, duration);
          preloadDarkness();
        } else failed(target, { name: 'AbortError' });
      }, reject);
    } catch (error) {
      reject(error);
    }
    if (gesture) {
      try { prime(target); } catch { /* The spare can still be retried from a future gesture. */ }
    }
    publish();
  }

  function preloadDarkness() {
    const connection = clock.navigator?.connection;
    if (!allowPreload || !nativeVolume || chapter !== DARKNESS_CHAPTER - 1 ||
        !wanted || !available() || !players.some(player => player.playing) ||
        !connection || connection.saveData || connection.effectiveType !== '4g' ||
        players.some(player => player.track === TRACKS.darkness)) return;
    const spare = getSpare();
    if (spare && spare.track === null && !spare.priming) loadTrack(spare, TRACKS.darkness, 'metadata');
  }

  function retry(event) {
    if (wanted && available() && event.isTrusted && !event.repeat && !['Tab', 'Escape'].includes(event.key) &&
        !event.altKey && !event.ctrlKey && !event.metaKey && !event.target?.closest?.('.sg-audio-sign')) {
      if (retryOnGesture) start(AUDIO_TIMING.toggle, true);
      else effects.unlock();
    }
  }

  function prepareEffects() {
    if (wanted && available()) effects.prepare(chapter);
  }

  function refresh() {
    if (disposed) return;
    if (available()) {
      start(AUDIO_TIMING.toggle);
      prepareEffects();
    } else suspend();
    publish();
  }

  function pagehide() { inPage = false; refresh(); }
  function pageshow() { inPage = true; refresh(); }

  document.addEventListener('visibilitychange', refresh);
  document.addEventListener('click', retry);
  document.addEventListener('keydown', retry);
  document.addEventListener('touchend', retry, { passive: true });
  clock.addEventListener('pagehide', pagehide);
  clock.addEventListener('pageshow', pageshow);

  return {
    setReady() { ready = true; queueMicrotask(refresh); },
    setActive(value) {
      if (active === value) return;
      active = value;
      if (active) queueMicrotask(refresh);
      else refresh();
    },
    setChapter(value) {
      const previous = selected();
      const initial = chapter === null;
      chapter = value;
      if (wanted && (initial || previous !== selected())) start(initial ? AUDIO_TIMING.toggle : AUDIO_TIMING.crossfade);
      preloadDarkness();
      prepareEffects();
      publish();
    },
    playEffect(name) {
      if (wanted && available()) effects.play(name);
    },
    toggle() {
      const playing = players.some(player => player.playing || player.pending);
      wanted = !(wanted && playing);
      persist();
      if (wanted) {
        start(AUDIO_TIMING.toggle, true);
        prepareEffects();
      } else {
        retryOnGesture = false;
        effects.suspend();
        players.filter(player => player.pending).forEach(stop);
        fade(null, AUDIO_TIMING.toggle);
      }
    },
    destroy() {
      if (disposed) return;
      disposed = true;
      effects.destroy();
      cancelFade();
      document.removeEventListener('visibilitychange', refresh);
      document.removeEventListener('click', retry);
      document.removeEventListener('keydown', retry);
      document.removeEventListener('touchend', retry);
      clock.removeEventListener('pagehide', pagehide);
      clock.removeEventListener('pageshow', pageshow);
      players.forEach(player => player.release());
    },
  };
}
