import { SOUND_EFFECTS } from './config.js';

// Decoded effects share one context alongside the streaming soundtrack.
export function createCinematicEffects() {
  const cues = Object.fromEntries(Object.entries(SOUND_EFFECTS).map(([name, config]) => [name, { ...config }]));
  let context;
  let destroyed = false;

  function unlock() {
    if (destroyed) return;
    const AudioContext = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    if (!AudioContext) return;
    try {
      context ??= new AudioContext();
      if (context.state !== 'running') void context.resume().catch(() => {});
    } catch { /* The visual sequence can continue if Web Audio is unavailable. */ }
  }

  function stop(cue) {
    const voice = cue.voice;
    if (!voice) return;
    voice.source.onended = null;
    voice.source.stop();
    voice.source.disconnect();
    voice.gain.disconnect();
    cue.voice = null;
  }

  async function load(cue) {
    if (cue.buffer || cue.request) return;
    cue.request = new AbortController();
    try {
      const response = await fetch(cue.src, { signal: cue.request.signal });
      if (!response.ok) return;
      const bytes = await response.arrayBuffer();
      if (destroyed) return;
      const decoded = await context.decodeAudioData(bytes);
      if (!destroyed) cue.buffer = decoded;
    } catch { /* Missing or unsupported media leaves the scene usable. */ }
    finally { cue.request = null; }
  }

  return {
    unlock,
    prepare(chapter) {
      if (destroyed) return;
      const eligible = Object.values(cues).filter(cue => chapter >= cue.prepareFromChapter);
      if (!eligible.length) return;
      unlock();
      if (context) eligible.forEach(cue => void load(cue));
    },
    play(name) {
      const cue = cues[name];
      // Playback is tied to the frame that displays the cue.
      if (!cue.buffer || context.state !== 'running') return;
      stop(cue);
      const source = context.createBufferSource();
      const gain = context.createGain();
      source.buffer = cue.buffer;
      gain.gain.value = cue.gain;
      source.connect(gain);
      gain.connect(context.destination);
      cue.voice = { source, gain };
      source.onended = () => {
        source.disconnect();
        gain.disconnect();
        cue.voice = null;
      };
      source.start();
    },
    suspend() {
      Object.values(cues).forEach(stop);
      if (context && context.state !== 'closed') void context.suspend().catch(() => {});
    },
    destroy() {
      destroyed = true;
      for (const cue of Object.values(cues)) {
        cue.request?.abort();
        stop(cue);
        cue.buffer = null;
      }
      if (context && context.state !== 'closed') void context.close().catch(() => {});
    },
  };
}
