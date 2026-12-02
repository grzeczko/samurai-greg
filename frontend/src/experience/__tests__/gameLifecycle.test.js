import { describe, expect, it, vi } from 'vitest';
import { createGameLifecycle } from '../gameLifecycle.js';
function setup() {
  const playing = { isPlaying: true, isPaused: false, pause: vi.fn(), resume: vi.fn() };
  playing.pause.mockImplementation(() => { playing.isPlaying = false; playing.isPaused = true; });
  playing.resume.mockImplementation(() => { playing.isPlaying = true; playing.isPaused = false; });
  const muted = { isPlaying: false, isPaused: true, resume: vi.fn() };
  const scene = { scene: { key: 'Level1' }, runTimer: { pauseRun: vi.fn(), resumeRun: vi.fn() }, input: { keyboard: { resetKeys: vi.fn() } }, player: { releaseInput: vi.fn() } };
  const game = { input: { keyboard: { addCapture: vi.fn(), removeCapture: vi.fn() } },
    scene: { getScenes: () => [scene], stop: vi.fn() }, sound: { getAll: () => [playing, muted], stopAll: vi.fn() },
    pause: vi.fn(), resume: vi.fn(), destroy: vi.fn(), loop: { started: true, sleep: vi.fn(), wake: vi.fn(), tick: vi.fn() } };
  const resetControls = vi.fn();
  return { game, scene, playing, muted, resetControls, lifecycle: createGameLifecycle(game, { captureKeys: [32, 37], resetControls }) };
}
describe('public Phaser lifecycle coordination', () => {
  it('sleeps rendering, stops input, pauses wall-clock scoring, and preserves individually paused audio', () => {
    const { game, scene, playing, muted, lifecycle } = setup();
    lifecycle.setActive(false);
    expect(game.pause).toHaveBeenCalledOnce(); expect(game.loop.sleep).toHaveBeenCalledOnce();
    expect(scene.runTimer.pauseRun).toHaveBeenCalledWith('experience-inactive');
    expect(game.input.keyboard.enabled).toBe(false);
    lifecycle.setActive(false); expect(game.loop.sleep).toHaveBeenCalledOnce();
    lifecycle.setActive(true); lifecycle.setFocused(true);
    expect(game.resume).toHaveBeenCalledOnce(); expect(game.loop.wake).toHaveBeenCalledOnce();
    expect(game.input.keyboard.enabled).toBe(true);
    expect(scene.runTimer.resumeRun).toHaveBeenCalledWith('experience-inactive');
    expect(playing.resume).toHaveBeenCalledOnce(); expect(muted.resume).not.toHaveBeenCalled();
  });
  it('keeps manual pause across owner changes and clears stuck keyboard/touch state', () => {
    const { game, scene, resetControls, lifecycle } = setup();
    lifecycle.setActive(true); lifecycle.setFocused(true); lifecycle.setManualPause(true);
    expect(scene.player.releaseInput).toHaveBeenCalled(); expect(resetControls).toHaveBeenCalled();
    lifecycle.setActive(false); lifecycle.setActive(true);
    expect(game.input.enabled).toBe(false);
    lifecycle.setManualPause(false); expect(game.input.enabled).toBe(true);
    lifecycle.setFocused(false); expect(game.input.keyboard.enabled).toBe(false);
  });
  it('destroys once and drains deferred destruction while the loop is asleep', () => {
    const { game, lifecycle } = setup();
    lifecycle.setActive(false); lifecycle.destroy(); lifecycle.destroy(); lifecycle.setActive(true);
    expect(game.sound.stopAll).toHaveBeenCalledOnce(); expect(game.scene.stop).toHaveBeenCalledWith('Level1'); expect(game.destroy).toHaveBeenCalledExactlyOnceWith(true);
    expect(game.loop.tick).toHaveBeenCalledOnce(); expect(game.loop.wake).not.toHaveBeenCalled();
  });
});
