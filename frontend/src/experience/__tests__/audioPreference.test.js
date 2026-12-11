import { expect, it, vi } from 'vitest';
import { AUDIO_PREFERENCE_KEY, createAudioPreference, GAME_AUDIO_SETTINGS_KEY,
  LEGACY_CINEMATIC_AUDIO_KEY, LEGACY_TITLE_AUDIO_KEY } from '../audioPreference.js';

function setup(entries) {
  const values = new Map(entries);
  const host = Object.assign(new EventTarget(), {
    localStorage: {
      getItem: key => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, value),
    },
  });
  return { host, values, preference: createAudioPreference(host) };
}

it.each([
  ['off', { muted: false, musicEnabled: true }, false],
  ['on', { muted: true, musicEnabled: false }, false],
  ['on', { muted: false, musicEnabled: false }, true],
  [null, { muted: false, musicEnabled: true }, true],
  [null, { muted: false, musicEnabled: false, sfxVolume: 0.3 }, null],
])('migrates cinematic %s and game %j to %s', (cinematic, game, expected) => {
  const { values, preference } = setup([
    [LEGACY_CINEMATIC_AUDIO_KEY, cinematic], [GAME_AUDIO_SETTINGS_KEY, JSON.stringify(game)],
  ]);
  expect(preference.get()).toBe(expected);
  expect(values.get(AUDIO_PREFERENCE_KEY)).toBe(expected === null ? undefined : expected ? 'on' : 'off');
  expect(values.get(GAME_AUDIO_SETTINGS_KEY)).toBe(JSON.stringify(game));
});

it('uses the title fallback if the newer game record is malformed and honors the migrated choice afterward', () => {
  const { host, values, preference } = setup([
    [LEGACY_TITLE_AUDIO_KEY, 'muted'], [GAME_AUDIO_SETTINGS_KEY, 'broken'],
  ]);
  expect(preference.get()).toBe(false);
  expect(preference.enableDefaultForGame()).toBe(false);
  values.set(LEGACY_CINEMATIC_AUDIO_KEY, 'on');
  expect(createAudioPreference(host).get()).toBe(false);
});

it('uses the game default in the current document until a visitor makes an explicit choice', () => {
  const { host, values, preference } = setup();
  const cinematic = vi.fn();
  const game = vi.fn();
  const unsubscribe = preference.subscribe(cinematic);
  preference.subscribe(game);
  expect(preference.get()).toBeNull();
  expect(preference.enableDefaultForGame()).toBe(true);
  expect(values.has(AUDIO_PREFERENCE_KEY)).toBe(false);
  expect(cinematic).toHaveBeenLastCalledWith(true, true);
  expect(game).toHaveBeenLastCalledWith(true, true);
  expect(preference.toggle()).toBe(false);
  expect(createAudioPreference(host).get()).toBe(false);
  unsubscribe();
  expect(preference.toggle()).toBe(true);
  expect(game).toHaveBeenLastCalledWith(true, true);
  expect(cinematic).toHaveBeenCalledTimes(2);
});

it('applies an explicit preference written by another tab without marking it as a gesture', () => {
  const { host, values, preference } = setup();
  const listener = vi.fn();
  preference.subscribe(listener);
  values.set(AUDIO_PREFERENCE_KEY, 'off');
  host.dispatchEvent(Object.assign(new Event('storage'), {
    key: AUDIO_PREFERENCE_KEY, storageArea: host.localStorage,
  }));
  expect(listener).toHaveBeenCalledExactlyOnceWith(false, false);
  expect(preference.get()).toBe(false);
});

it('picks up another tab’s choice when the controls mount again after navigation', () => {
  const { values, preference } = setup();
  const unsubscribe = preference.subscribe(vi.fn());
  unsubscribe();
  values.set(AUDIO_PREFERENCE_KEY, 'on');
  const listener = vi.fn();
  preference.subscribe(listener);
  expect(listener).toHaveBeenCalledExactlyOnceWith(true, false);
});
