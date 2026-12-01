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
