// A single owner for the animation frame chain, including repeated React effects.
export function createLoop(render, clock = globalThis) {
  let handle = null;
  const tick = time => {
    if (handle === null) return;
    render(time);
    if (handle !== null) handle = clock.requestAnimationFrame(tick);
  };
  return {
    get running() { return handle !== null; },
    resume() { if (handle === null) handle = clock.requestAnimationFrame(tick); },
    pause() { if (handle !== null) clock.cancelAnimationFrame(handle); handle = null; },
  };
}
