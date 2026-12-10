import { AUDIO_PREFERENCE, AUDIO_TIMING, AUDIO_VOLUMES, DARKNESS_CHAPTER, DRAW_SWORD_SAMPLE, TRACKS } from './config.js';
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
  mobileBudget = false,
} = {}) {
  let wanted = false;
  try { wanted = clock.localStorage.getItem(AUDIO_PREFERENCE) === 'on'; } catch { /* Storage is optional. */ }

  const players = [];
  const effects = createCinematicEffects();
  let chapter = null, destination = null;
  let ready = false;
  let active = false;
  let inPage = true;
  let disposed = false;
  let nativeVolume = true;
  let frame = null;
  let mixRamp = null, duckRamp = null, duck = 1;
  let retryOnGesture = false;
  let lastState;

  const selected = () => chapter === DARKNESS_CHAPTER ? TRACKS.darkness
    : chapter > DARKNESS_CHAPTER ? TRACKS.samurai : TRACKS.bamboo;
  const available = () => ready && active && chapter !== null && inPage && !document.hidden;
  const publish = () => {
    const enabled = players.some(player => player.playing && !player.media.paused && player.gain > 0);
    const visible = ready && active && chapter !== null;
    const starting = wanted && !enabled && players.some(player => player.pending && (mobileBudget || player.pending.gesture));
    if (lastState?.enabled !== enabled || lastState?.visible !== visible || Boolean(lastState?.starting) !== starting) {
      lastState = starting ? { enabled, visible, starting } : { enabled, visible };
      onState(lastState);
    }
  };
  const persist = () => {
    try { clock.localStorage.setItem(AUDIO_PREFERENCE, wanted ? 'on' : 'off'); } catch { /* Keep the session preference. */ }
  };

  function setGain(player, gain) {
    player.gain = gain;
    if (nativeVolume) player.media.volume = gain * duck;
    else player.media.muted = gain === 0;
  }

  function releaseSource(player) {
    if (!player.media.src) return;
    player.track = null;
    player.reload = false;
    player.media.removeAttribute('src');
    player.media.load();
  }

  function stop(player, release = false) {
    clearPending(player);
    player.playing = false;
    setGain(player, 0);
    player.media.pause();
    if (release && mobileBudget) releaseSource(player);
  }

  function clearPending(player) {
    if (player.pending) clock.clearTimeout(player.pending.timeout);
    player.pending = null;
  }

  function scheduleMix() {
    if (frame === null && (mixRamp || duckRamp)) frame = clock.requestAnimationFrame(mixFrame);
  }

  function interpolate(from, to, progress) {
    return from + (to - from) * (1 - Math.cos(Math.PI * progress)) / 2;
  }

  function mixFrame(now) {
    frame = null;
    if (duckRamp) {
      const { from, to, start, duration } = duckRamp;
      const progress = Math.min(1, (now - start) / duration);
      duck = interpolate(from, to, progress);
      if (progress === 1) duckRamp = null;
    }
    if (mixRamp) {
      const { levels, start, duration, onFinish } = mixRamp;
      const progress = Math.min(1, (now - start) / duration);
      if (progress === 1) {
        mixRamp = null;
        finishFade(levels, onFinish);
      } else {
        for (const level of levels) setGain(level.player, interpolate(level.from, level.to, progress));
      }
    } else {
      for (const player of players) setGain(player, player.gain);
    }
    publish();
    scheduleMix();
  }

  function finishFade(levels, onFinish) {
    for (const level of levels) {
      if (level.to === 0) stop(level.player, true);
      else setGain(level.player, level.to);
    }
    publish();
    onFinish?.();
  }

  function fade(to, duration, onFinish) {
    mixRamp = null;
    const levels = players.map(player => ({
      player, from: player.gain, to: player === to ? AUDIO_VOLUMES.playback : 0,
    }));
    if (!nativeVolume || levels.every(level => level.from === level.to)) {
      finishFade(levels, onFinish);
      return;
    }
    mixRamp = { levels, start: clock.performance.now(), duration, onFinish };
    scheduleMix();
  }

  function setDucking(enabled) {
    if (!nativeVolume) return;
    const to = enabled ? 1 - AUDIO_VOLUMES.drawDucking : 1;
    if (duckRamp?.to === to) return;
    duckRamp = duck === to ? null : {
      from: duck, to, start: clock.performance.now(), duration: enabled ? AUDIO_TIMING.duckIn : AUDIO_TIMING.duckOut,
    };
    scheduleMix();
  }

  function cancelMix() {
    mixRamp = duckRamp = null;
    duck = 1;
    if (frame !== null) clock.cancelAnimationFrame(frame);
    frame = null;
  }

  function suspend() {
    cancelMix();
    for (const player of players) stop(player, player.track !== selected());
    effects.suspend();
    publish();
  }

  function failed(player, error) {
    const keep = player.track === selected();
    stop(player, !keep);
    if (wanted && keep && available()) {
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
      if (spare.track === null && spare.media.src === SILENT_CLIP) stop(spare, true);
    };
    Promise.resolve(spare.media.play()).then(() => {
      spare.primed = true;
      finish();
    }, finish);
  }

  function start(duration, gesture = false) {
    if (!wanted || !available()) return;
    const track = selected();
    const target = players.find(player => player.track === track) ??
      (nativeVolume ? getSpare() : players[0]);
    if (!target) {
      if (players.length === 2) {
        // Make room for the latest destination without playing a third stream.
        const [first, second] = players;
        fade(first.gain >= second.gain ? first : second, AUDIO_TIMING.releasePlayer, () => start(duration));
      } else retryOnGesture = true;
      return;
    }
    for (const player of players) {
      if (player !== target && player.pending) stop(player, true);
    }
    retryOnGesture = false;

    if (target.track === track && target.playing && !target.media.paused) {
      fade(target, duration);
      if (gesture) unlockEffects();
      return;
    }
    if (target.track === track && target.pending && !gesture) return;
    mixRamp = null;
    loadTrack(target, track, 'none');
    // An explicit mobile opt-in starts at listening volume. Chapter changes still crossfade.
    if (mobileBudget && gesture && !players.some(player => player.playing)) setGain(target, AUDIO_VOLUMES.playback);
    clearPending(target);
    const request = { gesture };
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
          stop(target, track !== selected() || !wanted);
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
      unlockEffects();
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
      else unlockEffects();
    }
  }

  function unlockEffects() {
    // Keep Safari's first-gesture authorization for later effects. Other desktops
    // can wait until a trusted journey reaches an effect-bearing chapter.
    if (mobileBudget || !primeSpare) effects.prepare(Math.max(chapter, destination ?? chapter));
    else effects.unlock();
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
      if (mobileBudget) effects.retain(value);
      if (wanted && (initial || previous !== selected())) start(initial ? AUDIO_TIMING.toggle : AUDIO_TIMING.crossfade);
      preloadDarkness();
      prepareEffects();
      publish();
    },
    setDestination(stop) {
      if (!mobileBudget && primeSpare) return;
      destination = Math.max(0, stop - 1);
      // A trusted navigation gesture may be the only opportunity to unlock
      // Web Audio before the visual timeline reaches a cue.
      if (wanted && available() && clock.navigator?.userActivation?.isActive) unlockEffects();
    },
    playEffect(name) {
      if (!wanted || !available()) return;
      // A dropped frame can cross both landmarks. Clear any remaining draw
      // voice before the independent strike cue starts.
      if (name === 'swordSlash') effects.stop('drawSword', false);
      effects.play(name);
    },
    startDrawSword(remaining) {
      if (!wanted || !available()) return;
      const duration = Math.min(remaining, DRAW_SWORD_SAMPLE.end - DRAW_SWORD_SAMPLE.start);
      if (duration <= DRAW_SWORD_SAMPLE.tailFade) return;
      if (effects.play('drawSword', {
        offset: DRAW_SWORD_SAMPLE.end - duration,
        duration,
        tailFade: DRAW_SWORD_SAMPLE.tailFade,
        onEnd: () => setDucking(false),
      })) setDucking(true);
    },
    stopDrawSword() {
      effects.stop('drawSword');
      if (wanted && available()) setDucking(false);
    },
    toggle() {
      const playing = players.some(player => player.playing || player.pending);
      const previous = wanted;
      wanted = !(wanted && playing);
      persist();
      if (wanted) {
        start(AUDIO_TIMING.toggle, true);
        setDucking(false);
        prepareEffects();
      } else if (mobileBudget) {
        retryOnGesture = false;
        cancelMix();
        for (const player of players) stop(player, true);
        effects.retain(-1);
        publish();
      } else {
        retryOnGesture = false;
        duckRamp = null;
        effects.suspend();
        for (const player of players) if (player.pending) stop(player, true);
        fade(null, AUDIO_TIMING.toggle, () => { duck = 1; });
      }
      return previous === wanted ? undefined : wanted;
    },
    destroy() {
      if (disposed) return;
      disposed = true;
      effects.destroy();
      cancelMix();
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
