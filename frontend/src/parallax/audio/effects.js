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

  function disposeVoice(voice) {
    voice.source.onended = null;
    voice.source.disconnect();
    voice.gain.disconnect();
  }

  function stop(cue, fade = false) {
    const voice = cue.voice;
    if (!voice) return;
    cue.voice = null;
    if (fade && context.state === 'running') {
      const now = context.currentTime;
      const end = Math.min(voice.end, now + 0.015);
      if (end > now) {
        const gain = voice.gain.gain;
        gain.cancelScheduledValues(now);
        gain.setValueAtTime(voice.levelAt(now), now);
        gain.linearRampToValueAtTime(0, end);
        voice.source.stop(end);
        cue.fading = voice;
        voice.source.onended = () => {
          if (cue.fading === voice) cue.fading = null;
          disposeVoice(voice);
        };
        return;
      }
    }
    voice.source.stop();
    disposeVoice(voice);
  }

  function stopFading(cue) {
    if (!cue.fading) return;
    cue.fading.source.stop();
    disposeVoice(cue.fading);
    cue.fading = null;
  }

  async function load(cue) {
    if (cue.buffer || cue.request) return;
    const request = new AbortController();
    const decoder = context;
    cue.request = request;
    try {
      const response = await fetch(cue.src, { signal: request.signal });
      if (!response.ok) return;
      const bytes = await response.arrayBuffer();
      if (cue.request !== request) return;
      const decoded = await decoder.decodeAudioData(bytes);
      if (cue.request === request) cue.buffer = decoded;
    } catch { /* Missing or unsupported media leaves the scene usable. */ }
    finally { if (cue.request === request) cue.request = null; }
  }

  function release(cue) {
    cue.request?.abort();
    cue.request = null;
    stop(cue);
    stopFading(cue);
    cue.buffer = null;
  }

  function close() {
    if (context && context.state !== 'closed') void context.close().catch(() => {});
    context = null;
  }

  return {
    unlock,
    retain(chapter) {
      let needed = false;
      for (const cue of Object.values(cues)) {
        if (chapter >= cue.prepareFromChapter) needed = true;
        else release(cue);
      }
      if (!needed) close();
    },
    prepare(chapter) {
      if (destroyed) return;
      const eligible = Object.values(cues).filter(cue => chapter >= cue.prepareFromChapter);
      if (!eligible.length) return;
      unlock();
      if (context) eligible.forEach(cue => void load(cue));
    },
    play(name, { offset = 0, duration, tailFade = 0, onEnd } = {}) {
      const cue = cues[name];
      if (!cue.buffer || context.state !== 'running') return false;
      stopFading(cue);
      stop(cue);
      const start = context.currentTime;
      const length = Math.min(duration ?? cue.buffer.duration, cue.buffer.duration - offset);
      if (length <= 0) return false;
      const end = start + length;
      const source = context.createBufferSource();
      const gain = context.createGain();
      source.buffer = cue.buffer;
      gain.gain.value = cue.gain;
      if (tailFade) {
        gain.gain.setValueAtTime(cue.gain, end - tailFade);
        gain.gain.linearRampToValueAtTime(0, end);
      }
      source.connect(gain);
      gain.connect(context.destination);
      const voice = {
        source, gain, end,
        levelAt: time => tailFade ? cue.gain * Math.min(1, (end - time) / tailFade) : cue.gain,
      };
      cue.voice = voice;
      source.onended = () => {
        disposeVoice(voice);
        if (cue.voice !== voice) return;
        cue.voice = null;
        onEnd?.();
      };
      try {
        source.start(start, offset, length);
        return true;
      } catch {
        cue.voice = null;
        disposeVoice(voice);
        return false;
      }
    },
    stop(name, graceful = true) {
      const cue = cues[name];
      stop(cue, graceful);
      if (!graceful) stopFading(cue);
    },
    suspend() {
      for (const cue of Object.values(cues)) {
        stop(cue);
        stopFading(cue);
      }
      if (context && context.state !== 'closed') void context.suspend().catch(() => {});
    },
    destroy() {
      destroyed = true;
      for (const cue of Object.values(cues)) release(cue);
      close();
    },
  };
}
