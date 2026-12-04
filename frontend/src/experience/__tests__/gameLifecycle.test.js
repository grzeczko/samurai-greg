import { describe, expect, it, vi } from 'vitest';
import { createGameLifecycle } from '../gameLifecycle.js';
function setup(context) {
  const playing = { isPlaying: true, isPaused: false, loop: true, pause: vi.fn(), resume: vi.fn() };
  playing.pause.mockImplementation(() => { playing.isPlaying = false; playing.isPaused = true; });
  playing.resume.mockImplementation(() => { playing.isPlaying = true; playing.isPaused = false; });
  const muted = { isPlaying: false, isPaused: true, loop: true, resume: vi.fn() };
  const effect = { isPlaying: true, isPaused: false, loop: false, pause: vi.fn() };
  const destroyed = {
    pendingRemove: true,
    get loop() { throw new Error('Destroyed Phaser sounds no longer have a loop configuration'); },
  };
  const scene = { scene: { key: 'Level1' }, runTimer: { pauseRun: vi.fn(), resumeRun: vi.fn() }, input: { keyboard: { resetKeys: vi.fn() } }, player: { releaseInput: vi.fn() } };
  const game = { input: { keyboard: { addCapture: vi.fn(), removeCapture: vi.fn() } },
    scene: { getScenes: () => [scene], stop: vi.fn() }, sound: { context, getAll: () => [playing, muted, effect, destroyed], stopAll: vi.fn(), remove: vi.fn() },
    pause: vi.fn(), resume: vi.fn(), destroy: vi.fn(), loop: { started: true, sleep: vi.fn(), wake: vi.fn(), tick: vi.fn() } };
  const resetControls = vi.fn();
  return { game, scene, playing, muted, effect, resetControls, lifecycle: createGameLifecycle(game, { captureKeys: [32, 37], resetControls }) };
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
  it('keeps the visible codex audio context available while pausing gameplay and existing sounds', () => {
    const context = new EventTarget();
    context.state = 'running';
    context.suspend = vi.fn(async () => { context.state = 'suspended'; });
    context.resume = vi.fn(async () => { context.state = 'running'; });
    const { game, playing, effect, lifecycle } = setup(context);
    lifecycle.setActive(true);
    lifecycle.setManualPause(true, { withCodexAudio: true });
    expect(game.loop.sleep).toHaveBeenCalledOnce();
    expect(playing.pause).toHaveBeenCalledOnce();
    expect(effect.pause).not.toHaveBeenCalled();
    expect(game.sound.remove).not.toHaveBeenCalled();
    expect(context.suspend).not.toHaveBeenCalled();

    lifecycle.setActive(false);
    expect(context.suspend).toHaveBeenCalledOnce();
    expect(game.sound.remove).toHaveBeenCalledWith(effect);
    lifecycle.setActive(true);
    expect(context.resume).toHaveBeenCalledOnce();
    expect(game.input.enabled).toBe(false);
    expect(playing.resume).not.toHaveBeenCalled();

    lifecycle.setManualPause(false);
    expect(game.input.enabled).toBe(true);
    expect(playing.resume).toHaveBeenCalledOnce();
  });
  it('drops gameplay input during the victory fade and sleeps frames without muting victory audio', () => {
    const context = new EventTarget();
    context.state = 'running';
    context.suspend = vi.fn();
    const { game, playing, effect, lifecycle } = setup(context);
    lifecycle.setActive(true);
    lifecycle.setFocused(true);
    lifecycle.setVictory(true);
    expect(game.input.enabled).toBe(false);
    expect(game.input.keyboard.enabled).toBe(false);
    expect(game.loop.sleep).not.toHaveBeenCalled();

    lifecycle.setVictory(true, true);
    lifecycle.setControlsOpen(true);
    lifecycle.setControlsOpen(false);
    expect(game.loop.sleep).toHaveBeenCalledOnce();
    expect(game.input.enabled).toBe(false);
    expect(playing.pause).not.toHaveBeenCalled();
    expect(game.sound.remove).not.toHaveBeenCalledWith(effect);
    expect(context.suspend).not.toHaveBeenCalled();
    expect(game.destroy).not.toHaveBeenCalled();

    game.loop.wake.mockClear();
    lifecycle.setVictory(false);
    expect(game.loop.wake).toHaveBeenCalledOnce();
    expect(game.input.enabled).toBe(true);
    expect(game.input.keyboard.enabled).toBe(true);
  });
  it('destroys once and drains deferred destruction while the loop is asleep', () => {
    const { game, lifecycle } = setup();
    lifecycle.setActive(false); lifecycle.destroy(); lifecycle.destroy(); lifecycle.setActive(true);
    expect(game.sound.stopAll).toHaveBeenCalledOnce(); expect(game.scene.stop).toHaveBeenCalledWith('Level1'); expect(game.destroy).toHaveBeenCalledExactlyOnceWith(true);
    expect(game.loop.tick).toHaveBeenCalledOnce(); expect(game.loop.wake).not.toHaveBeenCalled();
  });
});
