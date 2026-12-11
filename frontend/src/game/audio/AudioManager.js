import { audioPreference, GAME_AUDIO_SETTINGS_KEY } from '../../experience/audioPreference.js';
import { authorizeQuestAudio } from '../../experience/audioContext.js';

const DEFAULT_SETTINGS = {
  masterVolume: 0.8,
  musicVolume: 0.32,
  sfxVolume: 0.65,
  ambientVolume: 0.22,
  uiVolume: 0.5,
};

const PHASER_SOUND_UNLOCKED_EVENT = 'unlocked';

const clamp01 = (value) => Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));

class AudioManager {
  constructor() {
    this.settings = { ...DEFAULT_SETTINGS };
    this.soundOwners = new WeakMap();
    try {
      const saved = JSON.parse(window.localStorage.getItem(GAME_AUDIO_SETTINGS_KEY));
      for (const key of Object.keys(DEFAULT_SETTINGS)) {
        this.settings[key] = clamp01(saved?.[key] ?? DEFAULT_SETTINGS[key]);
      }
    } catch { /* Keep the default volume mix. */ }
  }

  saveSettings() {
    try {
      window.localStorage.setItem(GAME_AUDIO_SETTINGS_KEY, JSON.stringify(this.settings));
    } catch { /* Keep the in-memory mix. */ }
  }

  getSettings() {
    const enabled = audioPreference.get() === true;
    return { ...this.settings, musicEnabled: enabled, muted: !enabled };
  }

  enableMusicFromUserGesture() {
    return audioPreference.enableDefaultForGame();
  }

  isActive(scene) {
    return this.soundOwners.get(scene.sound) !== false;
  }

  bindSoundManager(sound, initiallyActive) {
    const owners = this.soundOwners;
    owners.set(sound, initiallyActive);
    function sync() {
      const muted = !owners.get(sound) || audioPreference.get() !== true;
      sound.mute = muted;
      if (muted) {
        // Discard queued effects as well as their current output. Keep
        // scene-owned loops so the current cue can continue after a pause.
        sound.getAll().forEach(voice => {
          if (!voice.pendingRemove && !voice.loop) sound.remove(voice);
        });
      }
    }
    const unsubscribe = audioPreference.subscribe(sync);
    sync();
    return {
      setActive(value) {
        if (owners.get(sound) === value) return;
        owners.set(sound, value);
        sync();
      },
      destroy() {
        unsubscribe();
        owners.delete(sound);
      },
    };
  }

  setMasterVolume(value) {
    this.settings.masterVolume = clamp01(value);
    this.saveSettings();
  }

  setMusicVolume(value) {
    this.settings.musicVolume = clamp01(value);
    this.saveSettings();
  }

  setSfxVolume(value) {
    this.settings.sfxVolume = clamp01(value);
    this.saveSettings();
  }

  setAmbientVolume(value) {
    this.settings.ambientVolume = clamp01(value);
    this.saveSettings();
  }

  setUiVolume(value) {
    this.settings.uiVolume = clamp01(value);
    this.saveSettings();
  }

  getCategoryMultiplier(category) {
    switch (category) {
      case 'music':
        return this.settings.musicVolume;
      case 'ambient':
        return this.settings.ambientVolume;
      case 'ui':
        return this.settings.uiVolume;
      case 'sfx':
      default:
        return this.settings.sfxVolume;
    }
  }

  getEffectiveVolume(category, baseVolume = 1) {
    if (audioPreference.get() !== true) return 0;

    const scalar = this.settings.masterVolume * this.getCategoryMultiplier(category);
    return clamp01(baseVolume) * scalar;
  }

  resolveCategoryFromKey(key) {
    if (key === 'sfx-title-bgm' || key === 'sfx-game-bgm' || key === 'sfx-boss-bgm') {
      return 'music';
    }

    if (key === 'sfx-title-ambient') {
      return 'ambient';
    }

    if (key === 'sfx-menu-hover' || key === 'sfx-menu-confirm') {
      return 'ui';
    }

    return 'sfx';
  }

  playSfx(scene, key, config = {}, options = {}) {
    if (!scene.sound || !this.isActive(scene) || !scene.cache.audio.exists(key)) {
      return;
    }

    if (scene.sound.locked || (scene.sound.context && scene.sound.context.state !== 'running')) {
      return;
    }

    const category = options.category || this.resolveCategoryFromKey(key);
    const minInterval = options.minInterval ?? 35;
    const now = category === 'ui' ? performance.now() : scene.time?.now ?? performance.now();

    if (!scene.__audioLastPlay) {
      scene.__audioLastPlay = new Map();
    }

    const lastAt = scene.__audioLastPlay.get(key) ?? -Infinity;
    if (now - lastAt < minInterval) {
      return;
    }

    scene.__audioLastPlay.set(key, now);

    const baseVolume = config.volume ?? 1;
    const finalVolume = this.getEffectiveVolume(category, baseVolume);

    if (finalVolume <= 0.001) {
      return;
    }

    const sound = scene.sound.add(key);
    sound.once('complete', sound.destroy, sound);
    const started = sound.play({
      ...config,
      volume: finalVolume,
    });
    if (!started) scene.sound.remove(sound);
  }

  waitForSceneAudioUnlock(scene, timeoutMs = 900) {
    const sound = scene?.sound;

    if (!sound || !sound.locked) {
      return Promise.resolve(true);
    }

    if (typeof sound.once !== 'function') {
      return Promise.resolve(false);
    }

    return new Promise((resolve) => {
      let settled = false;
      let timeoutId = null;

      const finish = (unlocked) => {
        if (settled) {
          return;
        }

        settled = true;

        if (timeoutId !== null) {
          window.clearTimeout(timeoutId);
        }

        if (typeof sound.off === 'function') {
          sound.off(PHASER_SOUND_UNLOCKED_EVENT, handleUnlock);
        }

        resolve(unlocked);
      };

      const handleUnlock = () => finish(true);

      sound.once(PHASER_SOUND_UNLOCKED_EVENT, handleUnlock);
      timeoutId = window.setTimeout(() => {
        const contextRunning = sound.context?.state === 'running';
        finish(!sound.locked || contextRunning);
      }, timeoutMs);
    });
  }

  warmUpWebAudioContext(context) {
    if (!context || typeof context.createBufferSource !== 'function') {
      return;
    }

    try {
      const source = context.createBufferSource();
      const gain = context.createGain();

      source.buffer = context.createBuffer(1, 1, 22050);
      gain.gain.value = 0;
      source.connect(gain);
      gain.connect(context.destination);
      source.start(0);
      source.stop(context.currentTime + 0.01);
    } catch {
      // Silent unlock warm-up is best-effort only.
    }
  }

  markSceneAudioUnlocked(sound) {
    if (!sound || !sound.locked) {
      return;
    }

    sound.locked = false;
    sound.unlocked = false;
    sound.emit?.(PHASER_SOUND_UNLOCKED_EVENT, sound);
  }

  async unlockSceneAudio(scene) {
    const sound = scene?.sound;

    if (!sound || audioPreference.get() !== true) {
      return false;
    }

    if (!sound.locked && sound.context?.state !== 'suspended' && sound.context?.state !== 'interrupted') {
      return true;
    }

    const context = sound.context;
    if (globalThis.navigator?.userActivation?.isActive) authorizeQuestAudio(context);

    if (sound.locked && typeof sound.unlock === 'function') {
      try {
        sound.unlock();
      } catch {
        // Browser unlock quirks vary; direct context resume below is the reliable mobile path.
      }
    }

    if (!context || globalThis.navigator?.userActivation?.isActive) this.warmUpWebAudioContext(context);

    const shouldResumeContext = context
      && typeof context.resume === 'function'
      && (context.state === 'suspended' || context.state === 'interrupted');

    if (shouldResumeContext) {
      try {
        await context.resume();
        if (audioPreference.get() !== true || context.state === 'closed') return false;

        if (sound.locked && context.state === 'running') {
          this.markSceneAudioUnlocked(sound);
        }
      } catch {
        return this.waitForSceneAudioUnlock(scene, 450);
      }
    }

    if (sound.locked && context?.state === 'running') {
      this.markSceneAudioUnlocked(sound);
    }

    if (sound.locked) {
      return this.waitForSceneAudioUnlock(scene);
    }

    return !context || context.state === 'running';
  }

  ensureMusicTrack(scene, slot, key) {
    if (!scene.__audioTracks) {
      scene.__audioTracks = {};
    }

    const existing = scene.__audioTracks[slot];
    if (existing && existing.key === key && !existing.pendingRemove) {
      return existing;
    }

    if (existing && !existing.pendingRemove) {
      // Phaser sound destruction disconnects the Web Audio gain node. A live
      // volume tween must release its target before that node is disconnected.
      scene.tweens.killTweensOf(existing);
      existing.stop();
      existing.destroy();
      scene.__audioTracks[slot] = null;
    }

    if (!scene.sound || !scene.cache.audio.exists(key)) {
      return null;
    }

    const track = scene.sound.add(key, {
      loop: true,
      volume: 0,
    });

    scene.__audioTracks[slot] = track;
    return track;
  }

  syncMusicTrack(scene, slot, key, baseVolume = 1, fadeMs = 260) {
    const enabled = audioPreference.get() === true;
    const track = enabled ? this.ensureMusicTrack(scene, slot, key) : scene.__audioTracks?.[slot];

    if (!track || track.pendingRemove) {
      return null;
    }

    const nextVolume = this.getEffectiveVolume('music', baseVolume);

    scene.tweens.killTweensOf(track);

    if (nextVolume <= 0.001) {
      if (track.isPlaying) {
        if (enabled && fadeMs > 0) {
          scene.tweens.add({
            targets: track,
            volume: 0,
            duration: Math.max(120, fadeMs),
            ease: 'Sine.out',
            onComplete: () => track.pause(),
          });
        } else {
          track.setVolume(0);
          track.pause();
        }
      } else {
        track.setVolume(0);
      }

      return track;
    }

    if (track.isPaused && typeof track.resume === 'function') {
      track.resume();
    } else if (!track.isPlaying) {
      track.setVolume(0);
      track.play();
    }

    if (fadeMs > 0) {
      scene.tweens.add({
        targets: track,
        volume: nextVolume,
        duration: fadeMs,
        ease: 'Sine.out',
      });
    } else {
      track.setVolume(nextVolume);
    }

    return track;
  }

  fadeOutAndStop(scene, track, duration = 350, onComplete) {
    if (!track || track.pendingRemove || !track.isPlaying) {
      onComplete?.();
      return;
    }

    scene.tweens.killTweensOf(track);
    scene.tweens.add({
      targets: track,
      volume: 0,
      duration,
      ease: 'Sine.out',
      onComplete: () => {
        track.stop();
        onComplete?.();
      },
    });
  }
}

export const audioManager = new AudioManager();
