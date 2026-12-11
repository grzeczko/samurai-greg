export const AUDIO_PREFERENCE_KEY = 'samurai-greg-audio';
export const GAME_AUDIO_SETTINGS_KEY = 'samurai-greg-audio-settings';
export const LEGACY_CINEMATIC_AUDIO_KEY = 'samurai-greg-background-audio';
export const LEGACY_TITLE_AUDIO_KEY = 'samurai-greg-title-music';

const parse = value => value === 'on' ? true : value === 'off' ? false : null;

function readPreference(storage) {
  const saved = parse(storage.getItem(AUDIO_PREFERENCE_KEY));
  if (saved !== null) return saved;

  const cinematic = parse(storage.getItem(LEGACY_CINEMATIC_AUDIO_KEY));
  const title = storage.getItem(LEGACY_TITLE_AUDIO_KEY);
  let game = title === 'enabled' ? true : title === 'muted' ? false : null;
  try {
    const settings = JSON.parse(storage.getItem(GAME_AUDIO_SETTINGS_KEY));
    if (settings?.muted === true) game = false;
    else if (settings?.musicEnabled === true) game = true;
    // Legacy sliders could save musicEnabled:false before any explicit choice.
    else if (settings?.muted === false) game = null;
  } catch { /* A malformed game record does not invalidate another choice. */ }

  // A saved mute wins. With no choice, the first game start keeps its existing
  // gesture-based default, while the opening cinematic initially stays silent.
  const migrated = cinematic === false || game === false ? false : cinematic ?? game;
  if (migrated !== null) {
    try { storage.setItem(AUDIO_PREFERENCE_KEY, migrated ? 'on' : 'off'); } catch { /* Session only. */ }
  }
  return migrated;
}

export function createAudioPreference(host = globalThis) {
  let value = null;
  try { value = readPreference(host.localStorage); } catch { /* Storage is optional. */ }
  let stored = value;
  const listeners = new Set();

  function publish(next, gesture = false) {
    if (value === next) return;
    value = next;
    listeners.forEach(listener => listener(next, gesture));
  }

  function refreshStoredPreference() {
    const latest = readPreference(host.localStorage);
    if (latest === stored) return;
    stored = latest;
    publish(latest);
  }

  const storageChanged = event => {
    if (event.key !== AUDIO_PREFERENCE_KEY && event.key !== null) return;
    try {
      if (event.storageArea === host.localStorage) refreshStoredPreference();
    } catch { /* Keep the current session choice. */ }
  };
  return {
    get: () => value,
    subscribe(listener) {
      const reconnecting = listeners.size === 0;
      listeners.add(listener);
      if (reconnecting) {
        host.addEventListener?.('storage', storageChanged);
        try { refreshStoredPreference(); } catch { /* Storage is optional. */ }
      }
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) host.removeEventListener?.('storage', storageChanged);
      };
    },
    toggle() {
      const enabled = value !== true;
      try {
        host.localStorage.setItem(AUDIO_PREFERENCE_KEY, enabled ? 'on' : 'off');
        stored = enabled;
      } catch { /* Session only. */ }
      publish(enabled, true);
      return enabled;
    },
    enableDefaultForGame() {
      if (value === null) publish(true, true);
      return value === true;
    },
  };
}

export const audioPreference = createAudioPreference(typeof window === 'undefined' ? {} : window);
