import { expect, it, vi } from 'vitest';
import { audioManager } from '../../game/audio/AudioManager.js';

it('creates a fresh music track after scene shutdown instead of reusing a destroyed audio node', () => {
  const retired = { key: 'title-music', pendingRemove: true, stop: vi.fn(), destroy: vi.fn() };
  const fresh = { key: 'title-music' };
  const scene = { __audioTracks: { title: retired }, sound: { add: vi.fn(() => fresh) }, cache: { audio: { exists: () => true } } };
  expect(audioManager.ensureMusicTrack(scene, 'title', 'title-music')).toBe(fresh);
  expect(retired.stop).not.toHaveBeenCalled();
  expect(audioManager.ensureMusicTrack(scene, 'title', 'title-music')).toBe(fresh);
  expect(scene.sound.add).toHaveBeenCalledOnce();
});

it('retires a fading boss track before disconnecting its Web Audio node', () => {
  const actions = [];
  let volumeTweenActive = true;
  const boss = {
    key: 'boss-music',
    stop: () => actions.push('stop'),
    destroy: () => {
      if (volumeTweenActive) throw new Error('Volume tween targets a disconnected gain node');
      actions.push('destroy');
    },
  };
  const level = { key: 'level-music' };
  const scene = {
    __audioTracks: { level1: boss },
    tweens: { killTweensOf: vi.fn(track => {
      expect(track).toBe(boss);
      volumeTweenActive = false;
      actions.push('cancel tween');
    }) },
    cache: { audio: { exists: () => true } },
    sound: { add: vi.fn(() => level) },
  };
  expect(audioManager.ensureMusicTrack(scene, 'level1', 'level-music')).toBe(level);
  expect(actions).toEqual(['cancel tween', 'stop', 'destroy']);
});
