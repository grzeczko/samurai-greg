import { describe, expect, it, vi } from 'vitest';
import { createMobileCinematicRecovery, mobileRecoveryKey, readMobileRecovery } from './mobileCinematicRecovery.js';

function fixture(type = 'reload') {
  let now = 1_000_000;
  let raw = null;
  const doc = Object.assign(new EventTarget(), { hidden: false });
  const view = Object.assign(new EventTarget(), {
    document: doc,
    performance: { getEntriesByType: () => [{ type }] },
    sessionStorage: {
      getItem: key => key === mobileRecoveryKey ? raw : null,
      setItem: (key, value) => { if (key === mobileRecoveryKey) raw = value; },
    },
    setInterval: vi.fn(),
    clearInterval: vi.fn(),
  });
  return {
    view,
    boot: () => createMobileCinematicRecovery(view, () => now),
    status: () => readMobileRecovery(view, mobileRecoveryKey, now),
    marker: () => JSON.parse(raw),
    advance: ms => { now += ms; },
    pagehide: persisted => view.dispatchEvent(Object.assign(new Event('pagehide'), { persisted })),
  };
}

describe('mobile cinematic recovery', () => {
  it('uses low-memory after one suspected interruption and static after a second, with explicit retry', () => {
    const f = fixture();
    const first = f.boot();
    first.connect();
    first.setStageActive(true);
    first.settle(4);
    expect(f.marker()).toMatchObject({ profile: 'balanced', chapter: 4, state: 'active', interruptions: 0 });

    const second = f.boot();
    expect(second.profile).toBe('low');
    second.connect();
    expect(f.marker()).toMatchObject({ state: 'exit', interruptions: 1 });
    second.setStageActive(true);
    second.settle(6);
    const third = f.boot();
    expect(third.profile).toBe('static');
    third.connect();
    expect(f.marker()).toMatchObject({ state: 'exit', interruptions: 2, chapter: 6 });
    expect(f.status()).toMatchObject({ suspected: false, interruptions: 2 });
    third.choose('low');
    expect(f.marker()).toMatchObject({ state: 'exit', interruptions: 0, profile: 'low' });
  });

  it('ignores clean refreshes, backgrounding, completion and BFCache restoration', () => {
    const f = fixture();
    const recovery = f.boot();
    const disconnect = recovery.connect();
    recovery.setStageActive(true);
    f.pagehide(false);
    expect(f.status()).toMatchObject({ suspected: false, interruptions: 0 });
    f.view.dispatchEvent(new Event('pageshow'));
    f.view.document.hidden = true;
    f.view.document.dispatchEvent(new Event('visibilitychange'));
    expect(f.marker().state).toBe('background');
    expect(f.status().suspected).toBe(false);
    f.pagehide(false);
    expect(f.marker().state).toBe('exit');
    f.view.document.hidden = false;
    f.pagehide(true);
    expect(f.marker().state).toBe('background');
    f.view.dispatchEvent(new Event('pageshow'));
    expect(f.marker().state).toBe('active');
    recovery.finish();
    expect(f.marker().state).toBe('complete');
    expect(f.status().suspected).toBe(false);
    disconnect();
  });

  it('ignores stale or unavailable storage and does not infer an interruption on back/forward navigation', () => {
    const f = fixture('back_forward');
    const recovery = f.boot();
    recovery.connect();
    recovery.setStageActive(true);
    expect(f.status().suspected).toBe(false);
    f.advance(31 * 60_000);
    expect(f.status().previous).toBeNull();
    Object.defineProperty(f.view, 'sessionStorage', { get() { throw new Error('blocked'); } });
    expect(f.boot().profile).toBe('balanced');
    expect(() => recovery.choose('low')).not.toThrow();
  });
});
