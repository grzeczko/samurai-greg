const BUILD = {
  label: import.meta.env.VITE_QUEST_BUILD_LABEL || 'development',
  commit: import.meta.env.VITE_QUEST_BUILD_COMMIT || null,
  sourceFingerprint: import.meta.env.VITE_QUEST_SOURCE_FINGERPRINT || null,
};
const STORAGE_KEY = 'samurai-greg-quest-diagnostics-v2';
const LIMIT = 160;
const CRITICAL_LIMIT = 72;
const isCritical = name => /^(gate:|game-entry|game-engine|gameplay-start|environments-build|cinematic|codex-collect|boss-(approach|initialize|encounter-start|damage|defeat)|portal-|quest-complete|game-complete|webgl-|exception|unhandled|visibility|pagehide|pageshow|freeze|resume:)/.test(name);
const MILESTONES = [
  ...['game-entry', 'game-engine-create', 'gameplay-start', 'environments-build', 'cinematic-release',
    'boss-approach', 'boss-initialize', 'boss-encounter-start', 'boss-animation', 'boss-attack',
    'boss-damage', 'boss-defeat', 'portal-activate', 'projectile-create', 'player-attack']
    .flatMap(name => [`${name}:before`, `${name}:after`]),
  ...['education', 'skills', 'experience', 'earlier', 'achievements']
    .flatMap(zone => [`environment-enter:before:${zone}`, `environment-enter:after:${zone}`]),
  'quest-complete',
];
const milestoneNames = new Set(MILESTONES);
const SAMPLE_MS = 5000;

export const QUEST_DIAGNOSTICS_BUILD = import.meta.env.DEV || import.meta.env.MODE === 'quest-diagnostics';

export function questDiagnosticsRequested() {
  return QUEST_DIAGNOSTICS_BUILD && new URLSearchParams(location.search).get('questDiagnostics') === '1';
}

let session;

export function artworkMetrics(root) {
  if (!root) return null;
  const images = [...root.querySelectorAll('img[src]')].filter(image => image.naturalWidth);
  const canvases = [...root.querySelectorAll('canvas')];
  return {
    images: images.length,
    estimatedRgbaBytes: images.reduce((bytes, image) => bytes + image.naturalWidth * image.naturalHeight * 4, 0),
    canvases: canvases.length,
    canvasPixels: canvases.reduce((pixels, canvas) => pixels + canvas.width * canvas.height, 0),
  };
}

function startDiagnostics() {
  if (!questDiagnosticsRequested()) return null;

  const query = new URLSearchParams(location.search);
  const variant = query.get('gateVariant') ?? 'full';
  const checkpointMode = query.get('gateProbe');
  const stream = import.meta.env.MODE === 'quest-diagnostics' && query.get('gateCapture') === '1';
  const runs = new Map();
  const entries = [];
  const critical = [];
  const milestones = new Map();
  const run = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const storagePrefix = `${STORAGE_KEY}:${BUILD.label}`;
  let sequence = 0;
  let criticalSequence = 0;
  let storageAvailable = true;
  try {
    for (const [ring, slots] of [
      ['recent', Array.from({ length: LIMIT }, (_, index) => index)],
      ['important', Array.from({ length: CRITICAL_LIMIT }, (_, index) => index)],
      ['milestone', MILESTONES],
    ]) {
      for (const slot of slots) {
        const entry = JSON.parse(localStorage.getItem(`${storagePrefix}:${ring}:${slot}`));
        if (!entry?.run || !Number.isSafeInteger(entry.sequence)) continue;
        sequence = Math.max(sequence, entry.sequence);
        criticalSequence = Math.max(criticalSequence, entry.criticalSequence ?? 0);
        if (!runs.has(entry.run)) runs.set(entry.run, new Map());
        runs.get(entry.run).set(entry.sequence, entry);
      }
    }
  } catch { storageAvailable = false; }

  const recovered = [...runs.values()]
    .map(records => [...records.values()].sort((a, b) => a.sequence - b.sequence))
    .sort((a, b) => b.at(-1).sequence - a.at(-1).sequence);
  let lastRecordAt = performance.now();
  let collectGame;
  let longTasks = 0;
  let longestTaskMs = 0;
  const supportsLongTasks = window.PerformanceObserver?.supportedEntryTypes?.includes('longtask') ?? false;
  if (supportsLongTasks) {
    new PerformanceObserver(list => {
      for (const entry of list.getEntries()) {
        longTasks++;
        longestTaskMs = Math.max(longestTaskMs, Math.round(entry.duration));
      }
    }).observe({ type: 'longtask' });
  }

  function persist(ring, slot, entry) {
    if (!storageAvailable) return;
    try {
      localStorage.setItem(`${storagePrefix}:${ring}:${slot}`, JSON.stringify(entry));
    } catch { storageAvailable = false; }
  }

  function record(checkpoint, details) {
    const now = performance.now();
    let game;
    try {
      game = collectGame?.();
    } catch (error) {
      game = { snapshotError: String(error).slice(0, 160) };
    }
    const entry = {
      run, sequence: ++sequence, checkpoint, variant, checkpointMode,
      timestamp: Date.now(),
      elapsedMs: Math.round(now),
      sinceLastCheckpointMs: Math.round(now - lastRecordAt),
      hidden: document.hidden,
      viewport: [window.innerWidth, window.innerHeight, window.devicePixelRatio],
      heapBytes: performance.memory?.usedJSHeapSize ?? null,
      longTasks: supportsLongTasks ? { count: longTasks, maxMs: longestTaskMs } : null,
      intro: artworkMetrics(document.querySelector('.sg-parallax')),
      game,
      details,
    };
    lastRecordAt = now;
    entries.push(entry);
    if (entries.length > LIMIT) entries.shift();
    if (isCritical(checkpoint)) {
      entry.criticalSequence = ++criticalSequence;
      critical.push(entry);
      if (critical.length > CRITICAL_LIMIT) critical.shift();
      persist('important', criticalSequence % CRITICAL_LIMIT, entry);
    }
    persist('recent', sequence % LIMIT, entry);
    const milestone = checkpoint.startsWith('environment-enter:') ? `${checkpoint}:${details?.zone}` : checkpoint;
    if (milestoneNames.has(milestone)) {
      milestones.set(milestone, entry);
      persist('milestone', milestone, entry);
    }
    if (stream && (/^(gate:|webgl-|exception|unhandled|visibility|pagehide|page-heartbeat|quest-complete|game-complete)/.test(checkpoint))) {
      try {
        void fetch('/__quest/trace', {
          method: 'POST', mode: 'same-origin', keepalive: true,
          headers: { 'Content-Type': 'application/json', 'X-Quest-Diagnostics': '1' },
          body: JSON.stringify({ build: BUILD, ...entry }),
        }).catch(() => {});
      } catch { /* Local persistence remains available. */ }
    }
  }

  const read = () => ({
    schema: 2, build: BUILD, storageAvailable,
    current: entries.slice(), critical: critical.slice(), milestones: [...milestones.values()],
    previous: recovered[0] ?? [], recoveryHistory: recovered.slice(1),
  });
  window.questDiagnostics = {
    read,
    download() {
      const url = URL.createObjectURL(new Blob([JSON.stringify(read(), null, 2)], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `samurai-greg-${BUILD.label}-diagnostics.json`;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    },
  };
  window.addEventListener('error', event => {
    const target = event.target;
    const asset = target && (target.currentSrc || target.src || target.href);
    if (event.message || asset) {
      record('exception', { message: String(event.message || asset).slice(0, 300) });
    }
  }, true);
  window.addEventListener('unhandledrejection', event => record('unhandled-rejection', { message: String(event.reason).slice(0, 300) }));
  window.addEventListener('webglcontextcreationerror', event => record('webgl-creation-error', { message: event.statusMessage }), true);
  document.addEventListener('visibilitychange', () => record('visibility'));
  document.addEventListener('freeze', () => record('freeze'));
  document.addEventListener('resume', () => record('resume:document'));
  window.addEventListener('pagehide', event => record('pagehide', { preserved: event.persisted }));
  window.addEventListener('pageshow', event => record('pageshow', { preserved: event.persisted }));
  if (stream) setInterval(() => { if (!document.hidden) record('page-heartbeat'); }, SAMPLE_MS);
  record('diagnostic-start', { navigationType: performance.getEntriesByType('navigation')[0]?.type });
  return {
    record,
    watchGame(collect) {
      collectGame = collect;
      const timer = setInterval(() => { if (!document.hidden) record('game-sample'); }, SAMPLE_MS);
      return () => {
        clearInterval(timer);
        if (collectGame === collect) collectGame = undefined;
      };
    },
  };
}

function diagnostics() {
  if (session === undefined) session = startDiagnostics();
  return session;
}

export function questCheckpoint(name, details) {
  if (QUEST_DIAGNOSTICS_BUILD) diagnostics()?.record(name, details);
}

export function questDiagnosticsEnabled() {
  return QUEST_DIAGNOSTICS_BUILD && !!diagnostics();
}

export function traceBossAnimation(sprite, key, ignoreIfPlaying) {
  if (!questDiagnosticsEnabled() || (ignoreIfPlaying && sprite.anims.isPlaying && sprite.anims.currentAnim?.key === key)) {
    return sprite.play(key, ignoreIfPlaying);
  }
  questCheckpoint('boss-animation:before', { key });
  const playback = sprite.play(key, ignoreIfPlaying);
  questCheckpoint('boss-animation:after', { key, active: sprite.anims.currentAnim?.key });
  return playback;
}

export function observeQuestGame(game, eventBridge) {
  if (!QUEST_DIAGNOSTICS_BUILD) return undefined;
  const recorder = diagnostics();
  if (!recorder) return undefined;
  let maxFrameMs = 0;
  let frames = 0;
  let frameTotal = 0;
  const onStep = () => {
    const delta = game.loop.rawDelta;
    frames++;
    frameTotal += delta;
    maxFrameMs = Math.max(maxFrameMs, delta);
  };
  game.events.on('step', onStep);
  const stop = recorder.watchGame(() => {
    const scene = game.scene.getScenes(true)[0];
    const world = scene?.physics?.world;
    const objects = scene?.children?.getChildren() ?? [];
    const sounds = game.sound?.getAll() ?? [];
    const sources = Object.values(game.textures?.list ?? {}).flatMap(texture => texture.source);
    const audioCache = game.cache?.audio;
    const audioKeys = audioCache?.getKeys() ?? [];
    const decodedAudioBytes = audioKeys.reduce((bytes, key) => {
      const buffer = audioCache.get(key);
      return bytes + (buffer?.numberOfChannels ? buffer.length * buffer.numberOfChannels * 4 : 0);
    }, 0);
    const gl = game.renderer?.gl;
    const metrics = {
      frame: game.loop.frame,
      fps: Math.round(game.loop.actualFps),
      frameMs: frames ? { average: Math.round(frameTotal / frames), max: Math.round(maxFrameMs) } : null,
      renderer: gl ? 'WebGL' : 'Canvas',
      contextLost: game.renderer?.contextLost ?? false,
      framebuffer: game.canvas ? [game.canvas.width, game.canvas.height] : null,
      drawingBuffer: gl ? [gl.drawingBufferWidth, gl.drawingBufferHeight] : null,
      textureSources: sources.length,
      estimatedTextureRgbaBytes: Math.round(sources.reduce((bytes, source) => bytes + source.width * source.height * 4, 0)),
      glTextures: game.renderer?.glTextureWrappers?.length,
      glFramebuffers: game.renderer?.glFramebufferWrappers?.length,
      objects: objects.length,
      bodies: world ? world.bodies.size + world.staticBodies.size : null,
      particleEmitters: objects.filter(object => object.type === 'ParticleEmitter').length,
      audio: {
        instances: sounds.length, playing: sounds.filter(sound => sound.isPlaying).length,
        context: game.sound?.context?.state, cached: audioKeys.length, estimatedDecodedBytes: decodedAudioBytes,
      },
      timers: (scene?.time?._active?.length ?? 0) + (scene?.time?._pendingInsertion?.length ?? 0),
      listeners: [game.events, scene?.events, scene?.input, scene?.input?.keyboard, eventBridge].reduce(
        (total, emitter) => total + (emitter?.eventNames().reduce((count, name) => count + emitter.listenerCount(name), 0) ?? 0), 0),
      scene: scene?.scene.key,
      gate: scene?.gateCounts ? { ...scene.gateCounts, open: scene.isPortalOpen } : undefined,
      inputEnabled: game.input?.enabled,
      activeTweens: scene?.tweens?.getTweens().length,
      scenes: game.scene.getScenes(false).map(entry => ({
        key: entry.scene.key, active: entry.sys.isActive(), paused: entry.sys.isPaused(), sleeping: entry.sys.isSleeping(),
      })),
      gamePaused: game.isPaused,
      loopRunning: game.loop.running,
      physicsPaused: world?.isPaused,
      gameplayActive: scene?.isGameActive,
      pauseReasons: scene?.runTimer ? [...scene.runTimer.pauseReasons] : undefined,
      playerX: scene?.player?.getSprite()?.x,
      boss: scene?.boss ? { state: scene.boss.state, hp: scene.boss.hp, timers: scene.boss.timers.size ?? scene.boss.timers.length } : undefined,
    };
    maxFrameMs = frames = frameTotal = 0;
    return metrics;
  });
  const canvas = game.canvas;
  const audioContext = game.sound?.context;
  const audioState = () => recorder.record('gate:audio-context-state', { state: audioContext.state });
  audioContext?.addEventListener('statechange', audioState);
  const beforeLoss = () => recorder.record('webgl-context-loss:before-handler');
  const afterLoss = () => recorder.record('webgl-context-loss:after-handler');
  const beforeRestore = () => recorder.record('webgl-context-restore:before-handler');
  const afterRestore = () => recorder.record('webgl-context-restore:after-handler');
  canvas?.addEventListener('webglcontextlost', beforeLoss, true);
  canvas?.addEventListener('webglcontextlost', afterLoss);
  canvas?.addEventListener('webglcontextrestored', beforeRestore, true);
  canvas?.addEventListener('webglcontextrestored', afterRestore);
  recorder.record('game-engine-ready');
  return () => {
    recorder.record('game-engine-dispose');
    stop();
    audioContext?.removeEventListener('statechange', audioState);
    canvas?.removeEventListener('webglcontextlost', beforeLoss, true);
    canvas?.removeEventListener('webglcontextlost', afterLoss);
    canvas?.removeEventListener('webglcontextrestored', beforeRestore, true);
    canvas?.removeEventListener('webglcontextrestored', afterRestore);
    game.events.off('step', onStep);
  };
}
