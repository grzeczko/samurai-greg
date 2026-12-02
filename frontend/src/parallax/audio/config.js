import bamboo from '../../../../sounds/djovan-bamboo-wind-serenity-497194.mp3?url';
import darkness from '../../../../sounds/alexgrohl-dark-mystery-trailer-taking-our-time-131566.mp3?url';
import samurai from '../../../../sounds/tokyorifft-code-of-the-samurai-432532.mp3?url';
import swordSlash from '../../../../sounds/daviddumaisaudio-sword-slash-and-swing-185432.mp3?url';
import etherealChoir from '../../../../sounds/yodguard-ethereal_choir_voices-2-534657.mp3?url';

export const AUDIO_VOLUMES = Object.freeze({ playback: 0.3 });
export const AUDIO_TIMING = Object.freeze({
  crossfade: 2500,
  releasePlayer: 160,
  toggle: 500,
  startTimeout: 15_000,
  firstSwing: 5000,
  repeatSwingMin: 20_000,
  repeatSwingMax: 35_000,
});

export const AUDIO_PREFERENCE = 'samurai-greg-background-audio';
export const TRACKS = Object.freeze({ bamboo, darkness, samurai });
export const SOUND_EFFECTS = {
  resumeReveal: { src: etherealChoir, gain: 0.25, prepareFromChapter: 4 },
  swordSlash: { src: swordSlash, gain: 0.45, prepareFromChapter: 5 },
};
// Indices follow the existing, zero-based chapter callback.
export const DARKNESS_CHAPTER = 3;
