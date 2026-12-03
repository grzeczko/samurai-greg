export const MOBILE_RENDERING = Object.freeze({
  balanced: Object.freeze({
    artworkScale: 0.75, motionFps: 30, idleFps: 22, particleScale: 0.8, canvasLimit: 960, detailScale: 0.75,
  }),
  low: Object.freeze({
    artworkScale: 0.5, motionFps: 24, idleFps: 18, particleScale: 0.6, canvasLimit: 704, detailScale: 0.5,
  }),
});

export function createDrawCadence() {
  let next = null;
  return {
    reset() { next = null; },
    allows(time, fps) {
      // Follow a clock rather than counting rAF callbacks. High-refresh displays
      // and missed frames must not change the speed of the cinematic.
      if (next !== null && time + 0.6 < next) return false;
      const interval = 1000 / fps;
      next = next === null || time >= next + interval ? time + interval : next + interval;
      return true;
    },
  };
}
