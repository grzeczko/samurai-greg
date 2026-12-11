import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createBackgroundAudio } from '../audio/controller.js';
import { createAudioPreference, AUDIO_PREFERENCE_KEY, LEGACY_CINEMATIC_AUDIO_KEY } from '../../experience/audioPreference.js';
import { AUDIO_TIMING, TRACKS } from '../audio/config.js';

class Media extends EventTarget {
  paused = true;
  volume = 1;
  muted = false;
  src = '';
  preload = '';
  play = vi.fn(async () => { this.paused = false; });
  pause = vi.fn(() => {
    this.paused = true;
    this.dispatchEvent(new Event('pause'));
  });
  load = vi.fn();
  removeAttribute = vi.fn(() => { this.src = ''; });
}

let controller;
function setup({ preference = null, storageBlocked = false, hidden = false, createPlayer = () => new Media(), allowPreload = false, connection, primeSpare = false, mobileBudget = false } = {}) {
  const storage = new Map([[LEGACY_CINEMATIC_AUDIO_KEY, preference]]);
  const document = Object.assign(new EventTarget(), { hidden });
  const clock = Object.assign(new EventTarget(), {
    performance,
    requestAnimationFrame: callback => setTimeout(() => callback(performance.now()), 10),
    cancelAnimationFrame: clearTimeout,
    setTimeout,
    clearTimeout,
    navigator: { connection },
    localStorage: {
      getItem: key => { if (storageBlocked) throw new Error('denied'); return storage.get(key); },
      setItem: (key, value) => { if (storageBlocked) throw new Error('denied'); storage.set(key, value); },
    },
  });
  const audioPreference = createAudioPreference(clock);
  const media = [];
  const onState = vi.fn();
  controller = createBackgroundAudio(onState, {
    clock, document, preference: audioPreference, primeSpare, allowPreload, mobileBudget,
    createAudio: () => { const player = createPlayer(); media.push(player); return player; },
  });
  const expose = (chapter = 0) => {
    controller.setActive(true);
    controller.setChapter(chapter);
    controller.setReady();
  };
  const hide = hidden => {
    document.hidden = hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  };
  const state = () => onState.mock.lastCall[0];
  const gesture = () => document.dispatchEvent(Object.defineProperty(new Event('click'), 'isTrusted', { value: true }));
  return { media, expose, hide, state, storage, document, clock, gesture };
}

const advance = ms => vi.advanceTimersByTimeAsync(ms);
const settleToggle = () => advance(AUDIO_TIMING.toggle);
const settleCrossfade = () => advance(AUDIO_TIMING.crossfade);

beforeEach(() => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] }));
afterEach(() => { controller?.destroy(); vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('cinematic background audio', () => {
  it('creates no resources before opt-in and fades in the default loop and mutes immediately', async () => {
    const { media, expose, state, storage } = setup({ storageBlocked: true });
    expose();
    await advance(1000);
    expect(media).toHaveLength(0);
    expect(state()).toEqual({ visible: true, enabled: false });
    controller.toggle();
    expect(media[0].play).toHaveBeenCalledOnce();
    expect(media[0]).toMatchObject({ src: TRACKS.bamboo, loop: true, preload: 'none', volume: 0 });
    await settleToggle();
    expect(media[0].volume).toBe(.3);
    expect(state().enabled).toBe(true);
    controller.toggle();
    expect(media[0]).toMatchObject({ muted: true, volume: 0 });
    expect(media[0].paused).toBe(true);
    expect(state().enabled).toBe(false);
    expect(storage.get(AUDIO_PREFERENCE_KEY)).toBeUndefined();
  });

  it('starts desktop music on the opt-in and prepares effects at the first eligible destination', async () => {
    const contexts = vi.fn(function () {
      return { state: 'running', close: vi.fn(async () => {}), decodeAudioData: vi.fn(async () => ({})) };
    });
    vi.stubGlobal('AudioContext', contexts);
    const fetch = vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(1) }));
    vi.stubGlobal('fetch', fetch);
    const { clock, expose, media, state } = setup();
    clock.navigator.userActivation = { isActive: true };
    expose();
    controller.toggle();
    expect(media[0].play).toHaveBeenCalledOnce();
    expect(state().starting).toBe(true);
    controller.setDestination(3);
    expect(contexts).not.toHaveBeenCalled();
    controller.setDestination(5);
    expect(contexts).toHaveBeenCalledOnce();
    expect(fetch).toHaveBeenCalledTimes(2);
    await settleToggle();
    expect(state().enabled).toBe(true);
  });

  it('keeps the preference on when playback fails and retries on a story gesture', async () => {
    const { expose, media, state, gesture } = setup({
      createPlayer: () => {
        const player = new Media();
        player.play.mockRejectedValueOnce(new DOMException('Blocked', 'NotAllowedError'));
        return player;
      },
    });
    expose();
    controller.toggle();
    expect(state().starting).toBe(true);
    await advance(0);
    expect(state()).toEqual({ visible: true, enabled: true });
    gesture();
    await settleToggle();
    expect(media[0].play).toHaveBeenCalledTimes(2);
    expect(state()).toEqual({ visible: true, enabled: true });
  });

  it('requests mobile playback immediately and reports pending, playing, then off', async () => {
    let finishStart;
    const { media, expose, state } = setup({
      mobileBudget: true,
      createPlayer: () => {
        const player = new Media();
        player.play.mockImplementation(() => new Promise(resolve => {
          finishStart = () => { player.paused = false; resolve(); };
        }));
        return player;
      },
    });
    expose();
    controller.toggle();
    expect(media[0].play).toHaveBeenCalledOnce();
    expect(media[0].volume).toBe(.3);
    expect(state()).toEqual({ visible: true, enabled: true, starting: true });
    finishStart();
    await advance(0);
    expect(state()).toEqual({ visible: true, enabled: true });
    controller.toggle();
    expect(media[0]).toMatchObject({ paused: true, src: '' });
    expect(state()).toEqual({ visible: true, enabled: false });
    controller.toggle();
    expect(media).toHaveLength(1);
    expect(media[0].play).toHaveBeenCalledTimes(2);
  });

  it('clears the mobile starting state after a blocked play and retries on a story gesture', async () => {
    const { media, expose, state, gesture } = setup({
      mobileBudget: true,
      createPlayer: () => {
        const player = new Media();
        player.play.mockRejectedValueOnce(new DOMException('Blocked', 'NotAllowedError'));
        return player;
      },
    });
    expose();
    controller.toggle();
    expect(state().starting).toBe(true);
    await advance(0);
    expect(state()).toEqual({ visible: true, enabled: true });
    expect(media[0].paused).toBe(true);
    gesture();
    await advance(0);
    expect(state()).toEqual({ visible: true, enabled: true });
  });

  it('defers the mobile effects context and unloads faded music and unused cues', async () => {
    const close = vi.fn(async () => {});
    const contexts = vi.fn(function () {
      return { state: 'running', close, suspend: vi.fn(async () => {}), decodeAudioData: vi.fn(async () => ({})) };
    });
    const fetch = vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(1) }));
    vi.stubGlobal('AudioContext', contexts);
    vi.stubGlobal('fetch', fetch);
    const { media, expose } = setup({ mobileBudget: true });
    expose(2);
    controller.toggle();
    await settleToggle();
    expect(contexts).not.toHaveBeenCalled();
    controller.setChapter(3);
    await settleCrossfade();
    expect(contexts).not.toHaveBeenCalled();
    expect(media.map(player => player.src)).toEqual(['', TRACKS.darkness]);
    controller.setChapter(4);
    await settleCrossfade();
    expect(contexts).toHaveBeenCalledOnce();
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(media.map(player => player.src)).toEqual([TRACKS.samurai, '']);
    controller.setChapter(0);
    await settleCrossfade();
    expect(close).toHaveBeenCalledOnce();
    controller.toggle();
    await settleToggle();
    expect(media.every(player => !player.src && player.paused)).toBe(true);
  });

  it('starts directly with Darkness Falls and saves both explicit preferences', async () => {
    const { media, expose, storage } = setup();
    expose(3);
    controller.toggle();
    expect(media).toHaveLength(1);
    expect(media[0].src).toBe(TRACKS.darkness);
    await settleToggle();
    expect(storage.get(AUDIO_PREFERENCE_KEY)).toBe('on');
    controller.toggle();
    expect(storage.get(AUDIO_PREFERENCE_KEY)).toBe('off');
    await settleToggle();
    controller.setChapter(2);
    expect(media).toHaveLength(1);
  });

  it('crossfades both directions from current levels without restarting playing tracks', async () => {
    const { media, expose } = setup();
    expose(2);
    controller.toggle();
    await settleToggle();
    controller.setChapter(3);
    await advance(1000);
    const [bamboo, darkness] = media;
    const previous = media.map(track => track.volume);
    expect(previous[0]).toBeLessThan(.3);
    expect(previous[1]).toBeGreaterThan(0);
    expect(previous[0] + previous[1]).toBeCloseTo(.3);
    controller.setChapter(2);
    expect(media.map(track => track.volume)).toEqual(previous);
    await advance(400);
    controller.setChapter(3);
    controller.setChapter(3);
    await settleCrossfade();
    expect(bamboo).toMatchObject({ paused: true, volume: 0 });
    expect(darkness).toMatchObject({ paused: false, volume: .3 });
    expect(bamboo.play).toHaveBeenCalledOnce();
    expect(darkness.play).toHaveBeenCalledOnce();
    controller.setChapter(2);
    await settleCrossfade();
    expect(bamboo).toMatchObject({ paused: false, volume: .3 });
    expect(darkness).toMatchObject({ paused: true, volume: 0 });
  });

  it('plays Code of the Samurai directly in Chapter V and keeps it looping through VII', async () => {
    const { media, expose } = setup();
    expose(4);
    controller.toggle();
    await settleToggle();
    controller.setChapter(5);
    controller.setChapter(6);
    expect(media).toHaveLength(1);
    expect(media[0]).toMatchObject({ src: TRACKS.samurai, loop: true, volume: .3, paused: false });
    expect(media[0].play).toHaveBeenCalledOnce();
  });

  it('reuses the quieter player if the third track is selected during a crossfade', async () => {
    const { media, expose } = setup();
    expose(2);
    controller.toggle();
    await settleToggle();
    controller.setChapter(3);
    await advance(1700);
    controller.setChapter(4);
    expect(media.map(player => player.src)).toEqual([TRACKS.bamboo, TRACKS.darkness]);
    await advance(AUDIO_TIMING.releasePlayer / 2);
    expect(media[0].volume + media[1].volume).toBeCloseTo(.3);
    controller.setChapter(3);
    await settleCrossfade();
    expect(media.map(player => player.src)).toEqual([TRACKS.bamboo, TRACKS.darkness]);
    expect(media[1].play).toHaveBeenCalledOnce();
    controller.setChapter(2);
    await advance(800);
    controller.setChapter(4);
    await advance(AUDIO_TIMING.releasePlayer + AUDIO_TIMING.crossfade);
    expect(media).toHaveLength(2);
    expect(media[0]).toMatchObject({ src: TRACKS.samurai, paused: false, volume: .3 });
    expect(media[1]).toMatchObject({ src: TRACKS.darkness, paused: true, volume: 0 });
    controller.setChapter(3);
    await settleCrossfade();
    expect(media[1]).toMatchObject({ paused: false, volume: .3 });
  });

  it('keeps the outgoing track audible while media starts and ignores superseded requests', async () => {
    let resolveDarkness;
    const { media, expose } = setup({
      createPlayer: vi.fn()
        .mockImplementationOnce(() => new Media())
        .mockImplementationOnce(() => {
          const player = new Media();
          player.play.mockImplementation(() => new Promise(resolve => { resolveDarkness = resolve; }));
          return player;
        }),
    });
    expose();
    controller.toggle();
    await settleToggle();
    controller.setChapter(3);
    await advance(3000);
    expect(media[0]).toMatchObject({ paused: false, volume: .3 });
    controller.setChapter(2);
    resolveDarkness();
    await settleCrossfade();
    expect(media[0].play).toHaveBeenCalledOnce();
    expect(media[1]).toMatchObject({ paused: true, volume: 0 });
  });

  it('stops both tracks when disabled mid-fade and handles rapid toggles', async () => {
    const { media, expose, state } = setup();
    expose();
    controller.toggle();
    await settleToggle();
    controller.setChapter(3);
    await advance(700);
    controller.toggle();
    await advance(80);
    controller.toggle();
    await settleToggle();
    expect(media[1]).toMatchObject({ paused: false, volume: .3 });
    controller.setChapter(2);
    await advance(400);
    controller.toggle();
    await settleToggle();
    expect(media.every(track => track.paused && track.volume === 0)).toBe(true);
    expect(state().enabled).toBe(false);
  });

  it('keeps a restored preference after autoplay rejection and retries from a gesture', async () => {
    const { media, expose, state, storage, document } = setup({
      preference: 'on',
      createPlayer: () => {
        const player = new Media();
        player.play.mockRejectedValueOnce(new DOMException('Gesture required', 'NotAllowedError'));
        return player;
      },
    });
    expose();
    await settleToggle();
    expect(media[0].play).toHaveBeenCalledOnce();
    expect(state().enabled).toBe(true);
    expect(storage.get(AUDIO_PREFERENCE_KEY)).toBe('on');
    document.dispatchEvent(Object.defineProperty(new Event('click'), 'isTrusted', { value: true }));
    await settleToggle();
    expect(media[0].play).toHaveBeenCalledTimes(2);
    expect(state().enabled).toBe(true);
  });

  it('pauses on backgrounding, resumes the latest chapter, then unloads on teardown', async () => {
    const { media, expose, state, hide } = setup({ preference: 'on' });
    expose();
    await settleToggle();
    hide(true);
    expect(media[0].paused).toBe(true);
    expect(state().enabled).toBe(true);
    controller.setChapter(4);
    expect(media).toHaveLength(1);
    hide(false);
    await settleToggle();
    expect(media[0]).toMatchObject({ paused: false, src: TRACKS.samurai });
    controller.destroy();
    expect(media.every(track => track.paused && track.src === '')).toBe(true);
    hide(false);
    await settleToggle();
    expect(media[0].play).toHaveBeenCalledTimes(2);
  });

  it('handles asset errors, interruptions and network timeouts without discarding the preference', async () => {
    const { media, expose, state, gesture } = setup({
      createPlayer: () => {
        const player = new Media();
        player.play.mockImplementationOnce(() => new Promise(() => {}));
        return player;
      },
    });
    expose();
    controller.toggle();
    await advance(AUDIO_TIMING.startTimeout);
    expect(media[0].paused).toBe(true);
    expect(state().enabled).toBe(true);
    gesture();
    await settleToggle();
    expect(state().enabled).toBe(true);
    media[0].dispatchEvent(new Event('error'));
    expect(state().enabled).toBe(true);
    gesture();
    await settleToggle();
    media[0].pause();
    expect(state().enabled).toBe(true);
  });

  it('keeps chapter updates usable when the browser cannot create a media element', () => {
    const { expose, state } = setup({ createPlayer: () => { throw new Error('Audio unavailable'); } });
    expose();
    expect(() => controller.toggle()).not.toThrow();
    expect(() => controller.setChapter(3)).not.toThrow();
    expect(state()).toEqual({ visible: true, enabled: true });
  });

  it('preloads Darkness metadata only near Chapter IV on an eligible desktop connection', async () => {
    const connection = { saveData: true, effectiveType: '4g' };
    const { media, expose } = setup({ allowPreload: true, connection });
    expose();
    controller.toggle();
    await settleToggle();
    controller.setChapter(2);
    expect(media).toHaveLength(1);
    connection.saveData = false;
    controller.setChapter(1);
    controller.setChapter(2);
    expect(media[1]).toMatchObject({ preload: 'metadata', src: TRACKS.darkness });
    expect(media[1].play).not.toHaveBeenCalled();
  });

  it('primes Safari’s spare with silence during opt-in without loading the other MP3', async () => {
    const { media, expose } = setup({ primeSpare: true });
    expose(3);
    controller.toggle();
    expect(media[0].src).toBe(TRACKS.darkness);
    expect(media[1].src).toMatch(/^data:audio\/wav/);
    await settleToggle();
    expect(media[1]).toMatchObject({ paused: true, volume: 0 });
    controller.setChapter(2);
    await settleCrossfade();
    expect(media[1]).toMatchObject({ paused: false, src: TRACKS.bamboo, volume: .3 });
  });

  it('reuses one element when volume is system-controlled', async () => {
    const { media, expose, state } = setup({
      primeSpare: true,
      createPlayer: () => Object.defineProperty(new Media(), 'volume', { get: () => 1, set() {} }),
    });
    expose();
    controller.toggle();
    await advance(0);
    expect(media[0]).toMatchObject({ src: TRACKS.bamboo, muted: false, paused: false });
    controller.setChapter(3);
    await advance(0);
    expect(media).toHaveLength(1);
    expect(media[0]).toMatchObject({ src: TRACKS.darkness, muted: false, paused: false });
    controller.setChapter(4);
    await advance(0);
    expect(media).toHaveLength(1);
    expect(media[0]).toMatchObject({ src: TRACKS.samurai, muted: false, paused: false });
    controller.toggle();
    expect(media[0]).toMatchObject({ muted: true, paused: true });
    expect(state().enabled).toBe(false);
  });

  it('supersedes a pending source when the single-player fallback changes chapters', async () => {
    let finishDarkness;
    const { media, expose } = setup({
      createPlayer: () => {
        const player = Object.defineProperty(new Media(), 'volume', { get: () => 1, set() {} });
        player.play.mockImplementationOnce(() => new Promise(resolve => { finishDarkness = resolve; }));
        return player;
      },
    });
    expose(3);
    controller.toggle();
    controller.setChapter(4);
    await advance(0);
    finishDarkness();
    await advance(0);
    expect(media).toHaveLength(1);
    expect(media[0]).toMatchObject({ src: TRACKS.samurai, muted: false, paused: false });
  });
});
