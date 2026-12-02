import { describe, expect, it } from 'vitest';
import { initialExperience, experienceReducer as reduce, experienceState as state } from '../state.js';

describe('cinematic and quest ownership', () => {
  it('requires deliberate entry, then reports loading, ready, active and paused', () => {
    let value = initialExperience;
    expect(state(value)).toBe('cinematic-active');
    value = reduce(value, { type: 'FINALE' });
    expect(state(value)).toBe('cinematic-finale');
    expect(value.requested).toBe(false);
    value = reduce(value, { type: 'ENTER_GAME' });
    expect(state(value)).toBe('game-loading');
    value = reduce(value, { type: 'GAME_READY' });
    expect(state(value)).toBe('game-ready');
    value = reduce(value, { type: 'GAME_PHASE', phase: 'playing', paused: false });
    expect(state(value)).toBe('game-active');
    value = reduce(value, { type: 'FOREGROUND', visible: false });
    expect(state(value)).toBe('game-paused');
    value = reduce(value, { type: 'FOREGROUND', visible: true });
    expect(state(value)).toBe('game-active');
  });
  it('retains quest state through replay, backgrounding and repeated handoffs', () => {
    let value = { ...initialExperience, requested: true, ready: true, owner: 'game', phase: 'portal', paused: true };
    value = reduce(value, { type: 'REPLAY' });
    expect(state(value)).toBe('cinematic-replay');
    value = reduce(value, { type: 'FOREGROUND', visible: false });
    value = reduce(value, { type: 'FOREGROUND', visible: true });
    expect(state(value)).toBe('cinematic-replay');
    for (let i = 0; i < 5; i++) value = reduce(value, { type: 'ENTER_GAME' });
    expect(state(value)).toBe('game-paused');
    expect(value.phase).toBe('portal');
    value = reduce(value, { type: 'DEPART' });
    expect(state(value)).toBe('route-departure');
  });
  it('makes failures recoverable and does not resume an offscreen quest', () => {
    let value = reduce(initialExperience, { type: 'ENTER_GAME' });
    value = reduce(value, { type: 'FAILURE' });
    expect(state(value)).toBe('failure');
    value = reduce(value, { type: 'RETRY' });
    expect(state(value)).toBe('game-loading');
    value = reduce(value, { type: 'GAME_READY' });
    value = reduce(value, { type: 'GAME_VISIBILITY', visible: false });
    expect(state(value)).toBe('game-paused');
  });
});
