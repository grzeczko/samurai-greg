import { describe, expect, it, vi } from 'vitest';
import { captureDecision, captureGeometry, createNavigation, mapProgress, nearestStop, STOPS } from '../engine/navigation.js';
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
  function setup(reduced = false) {
    const root = new EventTarget(); root.clientHeight = 900;
    const nav = createNavigation(root, { isActive: () => true, isComplete: () => false, reducedMotion: () => reduced, onEscape: vi.fn() });
    return { nav, root };
  }
  it('uses original wheel easing and maximum speed', () => {
    const { nav } = setup(); nav.target = 6.4; nav.update(16, performance.now());
    expect(nav.current).toBeCloseTo(1.35 * .016); nav.destroy();
  });
  it('reduced motion snaps to the chapter without interpolation', () => {
    const { nav } = setup(true); nav.goTo(4); nav.update(16, performance.now()); expect(nav.current).toBe(3.72); nav.destroy();
  });
  it('destroy removes handlers and is idempotent', () => {
    const { nav, root } = setup(); const remove = vi.spyOn(root, 'removeEventListener');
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
