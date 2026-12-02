import { describe, expect, it, vi } from 'vitest';
import { captureDecision, captureGeometry, createNavigation, NAVIGATION, mapProgress, nearestStop, STOPS } from '../engine/navigation.js';
import { createLoop } from '../engine/lifecycle.js';

const decision = override => captureDecision({ active: true, progress: 3, complete: false, delta: 20, ...override });
describe('story mapping and capture/release', () => {
  it('clamps invalid progress and preserves chapter stops', () => {
    expect([-5, NaN, 2.75, 12].map(mapProgress)).toEqual([0, 0, 2.75, 6.4]);
    expect(STOPS.map(nearestStop)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });
  it.each([
    [{ progress: 0, delta: -1 }, 'released'], [{ progress: 0, delta: 1 }, 'captured'],
    [{ progress: 6.4, complete: true }, 'released'], [{ progress: 6.4, complete: false }, 'captured'],
    [{ progress: 6.4, complete: true, delta: -1 }, 'captured'], [{ active: false }, 'released'],
    [{ zoom: true }, 'released'], [{ excluded: true }, 'released'], [{ delta: 0 }, 'released'],
  ])('handles boundary and intent %j', (input, expected) => expect(decision(input)).toBe(expected));
  it('captures reverse motion immediately after a released boundary', () => {
    expect(decision({ progress: 6.4, complete: true })).toBe('released');
    expect(decision({ progress: 6.4, complete: true, delta: -5 })).toBe('captured');
  });
});
describe('navigation lifecycle', () => {
  const chapters = [
    [.28, .98], [1.05, 1.88], [1.95, 2.9], [3.05, 3.88], [4.2, 4.92], [5.3, 6.02], [6.06, 6.33],
  ].map(([a, b]) => ({ a, b }));
  function setup(reduced = false) {
    const root = new EventTarget();
    const nav = createNavigation(root, { chapters, isActive: () => true, canReleaseForward: () => false, reducedMotion: () => reduced, onEscape: vi.fn() });
    return { nav, root };
  }
  it('interpolates adjacent stops and reports a separate visible chapter and destination', () => {
    const { nav } = setup();
    // Fractional frame timestamps can round down when the start is subtracted.
    const clock = vi.spyOn(performance, 'now').mockReturnValueOnce(648.0001373060552);
    nav.next();
    clock.mockRestore();
    nav.update(nav.play.start + NAVIGATION.transitionMs / 2, () => true);
    expect(nav.current).toBeCloseTo(.275);
    expect(nav.transitioning).toBe(true);
    nav.update(nav.play.start + NAVIGATION.transitionMs, () => true);
    expect(nav.current).toBe(.55);
    expect(nav.chapterProgress).toBeGreaterThan(0);
    expect(nav.transitioning).toBe(false);
    nav.next();
    expect(nav.chapter).toBe(0);
    expect(nav.targetChapter).toBe(1);
    nav.destroy();
  });
  it('holds the visible frame during a distant jump and recovers from a retarget', () => {
    const { nav } = setup();
    nav.goTo(6);
    const prepare = vi.fn(() => false);
    expect(nav.update(nav.play.start + 16, prepare)).toBe(false);
    expect(prepare.mock.calls).toEqual([[STOPS[6]]]);
    expect(nav.chapter).toBe(0);
    expect(nav.targetChapter).toBe(5);
    nav.goTo(3);
    nav.update(performance.now(), () => true);
    expect(nav.chapter).toBe(2);
    expect(nav.current).toBe(STOPS[3]);
    expect(nav.transitioning).toBe(false);
    nav.destroy();
  });
  it('resumes the same story frame after a required asset becomes available', () => {
    const { nav } = setup();
    nav.next();
    const start = nav.play.start;
    nav.update(start + 300, () => true);
    const before = nav.current;
    nav.update(start + 400, () => false);
    expect(nav.current).toBe(before);
    nav.update(start + 2800, () => true);
    expect(nav.current).toBeGreaterThan(before);
    expect(nav.current).toBeLessThan(.55);
    expect(nav.transitioning).toBe(true);
    nav.update(start + 2400 + NAVIGATION.transitionMs, () => true);
    expect(nav.current).toBe(.55);
    nav.destroy();
  });
  it('reduced motion snaps to the chapter without interpolation', () => {
    const { nav } = setup(true);
    nav.setProgress(.55);
    nav.next();
    nav.update(performance.now(), () => true);
    expect(nav.current).toBe(1.45);
    nav.destroy();
  });
  it('destroy removes handlers and is idempotent', () => {
    const { nav, root } = setup();
    const remove = vi.spyOn(root, 'removeEventListener');
    nav.destroy(); const count = remove.mock.calls.length; nav.destroy();
    expect(count).toBe(6); expect(remove).toHaveBeenCalledTimes(count); expect(nav.captureState).toBe('released');
    nav.goTo(5); expect(nav.play).toBeNull();
  });
});
describe('animation loop ownership', () => {
  it('pause/resume is idempotent and cleans pending frames', () => {
    let id = 0; const queued = new Map();
    const clock = { requestAnimationFrame: fn => { queued.set(++id, fn); return id; }, cancelAnimationFrame: key => queued.delete(key) };
    const render = vi.fn(); const loop = createLoop(render, clock);
    loop.resume(); loop.resume(); expect(queued.size).toBe(1);
    const [key, fn] = [...queued][0]; queued.delete(key); fn(16);
    expect(render).toHaveBeenCalledTimes(1); expect(queued.size).toBe(1);
    loop.pause(); loop.pause(); expect(queued.size).toBe(0); expect(loop.running).toBe(false);
    loop.resume(); expect(queued.size).toBe(1); loop.pause();
  });
  it('does not reschedule after destruction during rendering', () => {
    const clock = { requestAnimationFrame: vi.fn(() => 1), cancelAnimationFrame: vi.fn() };
    const loop = createLoop(() => loop.pause(), clock); loop.resume(); clock.requestAnimationFrame.mock.calls[0][0](16);
    expect(clock.requestAnimationFrame).toHaveBeenCalledTimes(1);
  });
});

describe('persistent navigation viewport geometry', () => {
  it('aligns below the header and releases when less than half is visible', () => {
    expect(captureGeometry({ top: 64, bottom: 900 }, 836, 900, 64)).toEqual({ visible: true, aligned: true });
    expect(captureGeometry({ top: -500, bottom: 336 }, 836, 900, 64)).toEqual({ visible: false, aligned: false });
    expect(captureGeometry({ top: 100, bottom: 936 }, 836, 900, 64)).toEqual({ visible: true, aligned: false });
  });
});
