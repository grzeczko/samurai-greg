export const STOPS = [0, .55, 1.45, 2.75, 3.72, 4.6, 5.75, 6.4];
const LEG_MS = [2400, 2800, 3400, 3200, 3400, 3200, 2600];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const nearestStop = v => STOPS.reduce((n, x, i) => Math.abs(x - v) < Math.abs(STOPS[n] - v) ? i : n, 0);
export const mapProgress = t => clamp(Number.isFinite(t) ? t : 0, 0, 6.4);
const interactive = target => !!target.closest?.('a, button, input, textarea, select, [contenteditable], [data-game-controls]');

// Released gestures stay native; capture is evaluated anew for every direction change.
export function captureDecision({ active, progress, complete, delta, excluded = false, zoom = false }) {
  if (!active || excluded || zoom || !delta) return 'released';
  if ((progress <= .001 && delta < 0) || (complete && delta > 0)) return 'released';
  return 'captured';
}

export function captureGeometry(box, containerHeight, viewportHeight, inset = 0) {
  const height = Math.min(containerHeight, viewportHeight - inset);
  const shown = Math.min(box.bottom, viewportHeight) - Math.max(box.top, inset);
  return { visible: shown >= height * .5, aligned: Math.abs(box.top - inset) <= 1 };
}

export function createNavigation(root, config) {
  const cleanup = [];
  let destroyed = false, touch = null, pausedAt = null;
  const listen = (type, fn, options) => { root.addEventListener(type, fn, options); cleanup.push(() => root.removeEventListener(type, fn, options)); };
  const viewport = config.mobileStage ? window.visualViewport : null;
  const stageZoomed = () => (viewport?.scale ?? 1) > 1.01;
  if (viewport) {
    const updateZoom = () => root.toggleAttribute('data-mobile-zoomed', stageZoomed());
    updateZoom();
    viewport.addEventListener('resize', updateZoom);
    cleanup.push(() => viewport.removeEventListener('resize', updateZoom));
  }
  const n = {
    STOPS, nearestStop, target: 0, current: 0, lastScrollAt: 0, stop: 0, play: null,
    wheelDirection: 0, captureState: 'released',
    setActive(active) {
      if (!active && pausedAt === null) pausedAt = performance.now();
      else if (active && pausedAt !== null) {
        if (n.play) n.play.start += performance.now() - Math.max(pausedAt, n.play.start);
        pausedAt = null;
      }
    },
    release() { n.captureState = 'released'; touch = null; },
    setProgress(t) { n.play = null; n.target = n.current = mapProgress(t); n.stop = nearestStop(n.target); },
    goTo(i) {
      if (destroyed) return;
      i = clamp(Math.round(i), 0, STOPS.length - 1);
      const from = n.current, to = STOPS[i];
      const dur = config.reducedMotion() ? 0 : Math.abs(i - n.stop) === 1 && !n.play ? LEG_MS[Math.min(i, n.stop)] : clamp(1200 + Math.abs(to - from) * 700, 1800, 4500);
      n.play = { from, to, start: performance.now(), dur }; n.stop = i; n.lastScrollAt = performance.now();
    },
    update(dtMs, time) {
      if (n.play) {
        const p = n.play.dur ? clamp((time - n.play.start) / n.play.dur) : 1;
        n.target = n.current = n.play.from + (n.play.to - n.play.from) * (.5 - .5 * Math.cos(Math.PI * p));
        if (p >= 1) n.play = null;
      }
      if (config.reducedMotion()) n.current = n.target;
      else n.current += clamp((n.target - n.current) * (1 - Math.exp(-dtMs / 230)), -1.35 * dtMs / 1000, 1.35 * dtMs / 1000);
      if (Math.abs(n.current - n.target) < .0005) n.current = n.target;
    },
    destroy() { if (destroyed) return; destroyed = true; n.release(); cleanup.splice(0).forEach(fn => fn()); },
  };
  function capture(event, delta) {
    n.captureState = captureDecision({ active: !destroyed && config.isActive(), progress: n.current, complete: config.isComplete(), delta, excluded: interactive(event.target), zoom: event.ctrlKey || event.metaKey });
    return n.captureState === 'captured';
  }
  function step(dir) {
    if (n.play) return;
    let i = dir > 0 ? 0 : STOPS.length - 1;
    while (i >= 0 && i < STOPS.length && (dir > 0 ? STOPS[i] <= n.target + .0005 : STOPS[i] >= n.target - .0005)) i += dir;
    if (i >= 0 && i < STOPS.length) n.goTo(i);
  }
  function alignForCapture() {
    const box = root.getBoundingClientRect();
    const inset = parseFloat(getComputedStyle(root).scrollMarginTop) || 0;
    const geometry = captureGeometry(box, root.clientHeight, window.innerHeight, inset);
    if (!geometry.visible) { n.release(); return false; }
    if (!geometry.aligned) root.scrollIntoView({ block: 'start', behavior: 'instant' });
    return true;
  }
  listen('wheel', e => {
    const delta = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? root.clientHeight : 1);
    // Once the cinematic owns the intended gesture, align its container. Native
    // momentum can otherwise overshoot the exact top pixel and bypass capture.
    if (!capture(e, delta) || !alignForCapture()) return;
    e.preventDefault();
    const direction = Math.sign(delta);
    if (n.play || n.wheelDirection && direction !== n.wheelDirection) n.target = n.current;
    n.play = null; n.target = mapProgress(n.target + delta / 600); n.stop = nearestStop(n.target);
    n.wheelDirection = direction; n.lastScrollAt = performance.now();
  }, { passive: false });
  // Native touch panning stays enabled. Only interior vertical swipes are consumed;
  // at a boundary the browser owns the gesture from touchstart through touchend.
  listen('touchstart', e => {
    if (e.touches.length !== 1 || stageZoomed() || interactive(e.target) || e.target.closest?.('[data-sg=scrollbar]')) { touch = null; return; }
    touch = { y: e.touches[0].clientY, x: e.touches[0].clientX, captured: false };
  }, { passive: true });
  listen('touchmove', e => {
    if (!touch || e.touches.length !== 1 || stageZoomed()) { touch = null; return; }
    const dy = touch.y - e.touches[0].clientY;
    if (Math.abs(dy) <= Math.abs(touch.x - e.touches[0].clientX)) return;
    if (config.mobileStage) {
      if (!config.isActive()) return;
      if (e.cancelable) e.preventDefault();
      touch.captured = true;
      n.captureState = 'captured';
      return;
    }
    if (capture(e, dy) && alignForCapture()) { if (e.cancelable) e.preventDefault(); touch.captured = true; }
  }, { passive: false });
  listen('touchend', e => {
    if (!touch) return;
    const dy = touch.y - e.changedTouches[0].clientY;
    if (!config.mobileStage) {
      if (touch.captured && Math.abs(dy) > 40) step(Math.sign(dy));
      touch = null;
      return;
    }
    const dx = touch.x - e.changedTouches[0].clientX;
    const captured = touch.captured;
    n.release();
    if (!captured || stageZoomed() || !config.isActive() || Math.abs(dy) <= Math.max(40, Math.abs(dx))) return;
    if (dy > 0 && config.isComplete()) { config.onExit?.(); return; }
    step(Math.sign(dy));
  });
  listen('touchcancel', () => n.release());
  listen('keydown', e => {
    if (e.key === 'Escape' && config.isActive()) { n.release(); config.onEscape(); return; }
    if (interactive(e.target) || e.altKey || e.ctrlKey || e.metaKey) return;
    const dir = ['ArrowDown', 'PageDown', ' '].includes(e.key) ? (e.shiftKey ? -1 : 1) : ['ArrowUp', 'PageUp'].includes(e.key) ? -1 : 0;
    if (dir && capture(e, dir) && alignForCapture()) { e.preventDefault(); step(dir); }
    else if (config.isActive() && ['Home', 'End'].includes(e.key)) { e.preventDefault(); n.goTo(e.key === 'Home' ? 0 : 7); }
  });
  return n;
}
