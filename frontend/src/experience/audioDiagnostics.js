// Opt-in Vite development trace. No storage, uploads or extra audio contexts.
import { audioPreference } from './audioPreference.js';
import { selectRenderingProfile } from './renderingProfile.js';
import { getDeviceType, getMobileGameDeviceState } from '../hooks/useMobileGameDevice.js';

let gameSnapshot;
let nextId = 0;
const ids = new WeakMap();
const streams = new Set();

function trace(event, details) {
  console.info('[audioDebug]', JSON.stringify({
    ms: Math.round(performance.now()), event, preference: audioPreference.get(),
    active: navigator.userActivation?.isActive, activated: navigator.userActivation?.hasBeenActive,
    owner: document.querySelector('[data-experience]')?.dataset.experience, hidden: document.hidden,
    profile: document.querySelector('.sg-parallax')?.dataset.mobileBudget ?? selectRenderingProfile(window),
    streams: [...streams].map(media => ({ time: media.currentTime, muted: media.muted, volume: media.volume })),
    ...gameSnapshot?.(), ...details,
  }));
}

trace('browser', { userAgent: navigator.userAgent, platform: navigator.platform, device: getDeviceType(),
  touchPoints: navigator.maxTouchPoints, ...getMobileGameDeviceState() });
window.addEventListener('error', event => trace('error', { message: event.message }));
window.addEventListener('unhandledrejection', event => trace('rejection', { message: String(event.reason) }));
document.addEventListener('visibilitychange', () => trace('visibility'));
document.addEventListener('pointerdown', event => {
  if (event.target.closest('canvas, button')) trace('pointerdown', { trusted: event.isTrusted, pointer: event.pointerType });
}, true);
document.addEventListener('click', event => {
  if (event.target.closest('button')) trace('click', { trusted: event.isTrusted, begin: !!event.target.closest('.objective-screen__button') });
}, true);

window.Audio = new Proxy(window.Audio, {
  construct(Target, args) {
    const media = new Target(...args);
    media.addEventListener('playing', () => { streams.add(media); trace('media playing'); });
    media.addEventListener('pause', () => { streams.delete(media); trace('media paused'); });
    media.addEventListener('error', () => { streams.delete(media); trace('media error', { message: media.error?.message }); });
    return media;
  },
});

const key = window.AudioContext ? 'AudioContext' : 'webkitAudioContext';
if (window[key]) window[key] = new Proxy(window[key], {
  construct(Target, args) {
    const context = new Target(...args);
    const id = ++nextId;
    ids.set(context, id);
    const log = (event, error) => trace(event, { id, state: context.state, error: error && String(error) });
    log('context created');
    context.addEventListener('statechange', () => log('context state'));
    const resume = context.resume.bind(context);
    context.resume = () => {
      log('resume');
      try {
        const result = resume();
        result.then(() => log('resumed'), error => log('resume failed', error));
        return result;
      } catch (error) {
        log('resume failed', error);
        throw error;
      }
    };
    return context;
  },
});

window.__traceGameAudio = (game, bridge, manager) => {
  const { sound, cache } = game;
  const { context, masterVolumeNode } = sound;
  const analyser = masterVolumeNode && context.createAnalyser();
  if (analyser) masterVolumeNode.connect(analyser);
  const samples = new Float32Array(analyser?.fftSize ?? 0);
  gameSnapshot = () => {
    analyser?.getFloatTimeDomainData(samples);
    return {
      gameContext: ids.get(context), gameState: context?.state, clock: context?.currentTime,
      locked: sound.locked, muted: sound.mute, paused: game.isPaused, mix: manager.getSettings(),
      voices: sound.getAll().filter(v => !v.pendingRemove && v.isPlaying).map(v => [v.key, v.volume]),
      peak: context?.state === 'running' ? samples.reduce((peak, v) => Math.max(peak, Math.abs(v)), 0) : 0,
    };
  };
  trace('Phaser ready', { sampleRate: context?.sampleRate, codecs: game.device.audio, ...getMobileGameDeviceState() });
  for (const name of ['game:entry-ready', 'game:load-error', 'game:started', 'game:audio-toggle', 'game:audio-blocked']) {
    const record = value => {
      if (name === 'game:entry-ready' || name === 'game:load-error') {
        trace(name, { error: value?.message, decoded: cache.audio.getKeys().map(k => [k, cache.audio.get(k)?.duration]) });
      } else {
        trace(name, { value: typeof value === 'boolean' ? value : undefined });
        setTimeout(() => trace(name + ' output'), 1200);
      }
    };
    bridge.on(name, record);
    game.events.once('destroy', () => bridge.off(name, record));
  }
  game.events.once('destroy', () => { gameSnapshot = null; trace('Phaser destroyed'); });
};
