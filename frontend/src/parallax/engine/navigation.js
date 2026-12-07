export const STOPS = [0, .55, 1.45, 2.81, 3.72, 4.6, 5.75, 6.4];
export const NAVIGATION = Object.freeze({
  transitionMs: 1400,
  reducedMotionMs: 0,
  wheelQuietMs: 180,
  momentumSuppressionMs: 400,
  mouseWheelThreshold: 48,
  trackpadThreshold: 72,
  swipeThreshold: 48,
  swipeIntent: 8,
  browserEdge: 24,
});

const lastStop = STOPS.length - 1;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const nearestStop = v => STOPS.reduce((n, x, i) => Math.abs(x - v) < Math.abs(STOPS[n] - v) ? i : n, 0);
export const mapProgress = t => clamp(Number.isFinite(t) ? t : 0, 0, STOPS[lastStop]);
const interactive = target => !!target.closest?.(
  'a, button, input, textarea, select, summary, [contenteditable], [role=button], [role=slider], [role=menu], [data-game-controls]'
);
const dialog = target => target.closest?.('dialog, [role=dialog]');
const scrollRegion = target => target.closest?.('[data-sg-overflow]');
const overflows = region => region && region.scrollHeight > region.clientHeight + 1;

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
  const viewport = globalThis.window?.visualViewport;
  const zoomed = () => (viewport?.scale ?? 1) > 1.01;
  let destroyed = false, touch = null, pausedAt = null, wheel = null, acceptedWheelAt = -Infinity;
  const listen = (element, type, fn, options) => {
    element.addEventListener(type, fn, options);
    cleanup.push(() => element.removeEventListener(type, fn, options));
  };
  const n = {
    current: 0, target: 0, stop: 0, chapter: 0, play: null, captureState: 'released',
    get visibleChapter() { return n.current < config.chapters[0].a ? -1 : n.chapter; },
    get targetChapter() { return Math.max(0, n.stop - 1); },
    get transitioning() { return n.play !== null; },
    get chapterProgress() {
      const chapter = config.chapters[n.chapter];
      return clamp((n.current - chapter.a) / (chapter.b - chapter.a));
    },
    setActive(active) {
      if (!active && pausedAt === null) pausedAt = performance.now();
      else if (active && pausedAt !== null) {
        if (n.play) {
          n.play.start += performance.now() - Math.max(pausedAt, n.play.start);
          if (n.play.blockedAt !== null) n.play.blockedAt += performance.now() - Math.max(pausedAt, n.play.blockedAt);
        }
        pausedAt = null;
      }
    },
    release() { n.captureState = 'released'; touch = null; wheel = null; },
    setProgress(t) {
      n.release();
      acceptedWheelAt = -Infinity;
      n.play = null;
      n.current = n.target = mapProgress(t);
      n.stop = nearestStop(n.target);
    },
    goTo(stop, method) {
      if (destroyed || !Number.isFinite(stop)) return false;
      stop = clamp(Math.round(stop), 0, lastStop);
      const to = STOPS[stop];
      if (n.target === to) return false;
      // A retarget starts at the last rendered position. Distant destinations
      // cut to their scene so skipped chapters never activate or request art.
      const visibleStop = n.visibleChapter + 1;
      const cut = Math.abs(stop - visibleStop) > 1;
      n.play = { from: n.current, cut, start: performance.now(), blockedAt: null };
      n.target = to;
      n.stop = stop;
      config.onDestination?.(stop, method, visibleStop);
      return true;
    },
    next(method) { return n.goTo(n.stop + 1, method); },
    previous(method) { return n.goTo(n.stop - 1, method); },
    beginning(method) { return n.goTo(0, method); },
    final(method) { return n.goTo(lastStop, method); },
    update(time, prepare) {
      const play = n.play;
      const duration = config.reducedMotion() ? NAVIGATION.reducedMotionMs : NAVIGATION.transitionMs;
      const effectiveTime = play?.blockedAt ?? time;
      const settled = !play || play.cut || !duration || effectiveTime >= play.start + duration;
      const p = settled ? 1 : clamp((effectiveTime - play.start) / duration);
      const t = p === 1 ? n.target : play.from + (n.target - play.from) * (.5 - .5 * Math.cos(Math.PI * p));
      if (!prepare(t)) {
        // Hold the last frame and retry the same timeline position when ready.
        if (play && play.blockedAt === null) play.blockedAt = time;
        return false;
      }
      n.current = t;
      n.chapter = 0;
      for (const [i, chapter] of config.chapters.entries()) {
        if (t >= chapter.a - .12) n.chapter = i;
        else break;
      }
      if (p === 1) n.play = null;
      else if (play.blockedAt !== null) {
        play.start += time - play.blockedAt;
        play.blockedAt = null;
      }
      return true;
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      n.release();
      n.play = null;
      cleanup.splice(0).forEach(fn => fn());
    },
  };

  function step(direction, method) {
    if (n.transitioning) return;
    if (direction > 0) n.next(method);
    else n.previous(method);
  }

  function captures(delta, excluded = false) {
    n.captureState = captureDecision({
      active: !destroyed && config.isActive(), progress: n.current,
      complete: config.canReleaseForward() && !n.transitioning && n.stop === lastStop,
      delta, excluded, zoom: zoomed(),
    });
    return n.captureState === 'captured';
  }

  function stageGeometry() {
    const inset = parseFloat(getComputedStyle(root).scrollMarginTop) || 0;
    return captureGeometry(root.getBoundingClientRect(), root.clientHeight, window.innerHeight, inset);
  }

  function alignForCapture() {
    const geometry = stageGeometry();
    if (!geometry.visible) return false;
    if (!geometry.aligned) root.scrollIntoView({ block: 'start', behavior: 'instant' });
    return true;
  }

  listen(root, 'wheel', event => {
    if (event.ctrlKey || event.metaKey || zoomed() || interactive(event.target) || dialog(event.target) || !config.isActive()) return;
    if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
    const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? root.clientHeight : 1);
    const direction = Math.sign(delta);
    const scroll = scrollRegion(event.target);
    const panelGesture = overflows(scroll);
    const now = performance.now();
    if (!wheel || now - wheel.last > NAVIGATION.wheelQuietMs) {
      wheel = { last: now, direction, delta: 0, consumed: false, native: false };
      wheel.native = !captures(delta, panelGesture) || !alignForCapture();
    }
    wheel.last = now;
    // The whole gesture belongs to the panel, including its momentum at either edge.
    if (panelGesture) wheel.native = true;
    if (wheel.native || !event.cancelable) return;
    event.preventDefault();
    if (wheel.consumed) return;
    if (n.transitioning || now - acceptedWheelAt < NAVIGATION.momentumSuppressionMs) {
      wheel.consumed = true;
      return;
    }
    if (wheel.direction !== direction) {
      wheel.direction = direction;
      wheel.delta = 0;
    }
    wheel.delta += Math.abs(delta);
    const mouseLike = event.deltaMode !== 0 || Math.abs(delta) >= 100;
    if (wheel.delta < (mouseLike ? NAVIGATION.mouseWheelThreshold : NAVIGATION.trackpadThreshold)) return;
    wheel.consumed = true;
    acceptedWheelAt = now;
    step(direction, 'scroll');
  }, { passive: false });

  listen(root, 'touchstart', event => {
    touch = null;
    if (event.touches.length !== 1 || zoomed() || interactive(event.target) || dialog(event.target) ||
        event.target.closest?.('[data-sg=scrollbar]') || overflows(scrollRegion(event.target))) return;
    const { clientX: x, clientY: y } = event.touches[0];
    if (x < NAVIGATION.browserEdge || x > window.innerWidth - NAVIGATION.browserEdge) return;
    touch = { x, y, intent: null };
  }, { passive: true });
  listen(root, 'touchmove', event => {
    if (!touch || event.touches.length !== 1 || zoomed()) { touch = null; return; }
    const dy = touch.y - event.touches[0].clientY;
    const dx = touch.x - event.touches[0].clientX;
    if (!touch.intent && Math.max(Math.abs(dy), Math.abs(dx)) >= NAVIGATION.swipeIntent) {
      touch.intent = Math.abs(dy) > Math.abs(dx) * 1.25 && captures(dy) && stageGeometry().visible ? 'story' : 'native';
    }
    if (touch.intent === 'story') {
      if (event.cancelable) event.preventDefault();
      else touch = null;
    }
  }, { passive: false });
  listen(root, 'touchend', event => {
    const swipe = touch;
    touch = null;
    if (swipe?.intent !== 'story' || zoomed() || !config.isActive()) return;
    const dy = swipe.y - event.changedTouches[0].clientY;
    const dx = swipe.x - event.changedTouches[0].clientX;
    if (Math.abs(dy) >= NAVIGATION.swipeThreshold && Math.abs(dy) > Math.abs(dx) * 1.25 && alignForCapture()) step(Math.sign(dy), 'swipe');
  }, { passive: true });
  listen(root, 'touchcancel', () => { touch = null; }, { passive: true });

  listen(globalThis.document ?? root, 'keydown', event => {
    const region = scrollRegion(event.target);
    const inReader = region?.closest('[data-sg=story-dialog]');
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || interactive(event.target) ||
        (dialog(event.target) && !inReader)) return;
    if (event.target !== globalThis.document?.body && event.target !== globalThis.document?.documentElement && !root.contains(event.target)) return;
    if (event.key === 'Escape' && !inReader && root.contains(event.target) && config.isActive()) {
      n.release();
      config.onEscape();
      return;
    }
    if (overflows(region)) {
      // Keep focus and vertical scroll keys inside the caption, including in WebKit.
      const page = region.clientHeight * .9;
      const distances = { ArrowDown: 40, ArrowUp: -40, PageDown: page, PageUp: -page, ' ': event.shiftKey ? -page : page };
      if (Object.hasOwn(distances, event.key)) {
        event.preventDefault();
        region.scrollBy(0, distances[event.key]);
      } else if (event.key === 'Home' || event.key === 'End') {
        event.preventDefault();
        region.scrollTop = event.key === 'Home' ? 0 : region.scrollHeight;
      }
      return;
    }
    if (inReader) return;
    const direction = ['ArrowDown', 'ArrowRight', 'PageDown'].includes(event.key) ? 1
      : ['ArrowUp', 'ArrowLeft', 'PageUp'].includes(event.key) ? -1
      : event.key === ' ' ? (event.shiftKey ? -1 : 1) : 0;
    if (direction && captures(direction) && alignForCapture()) {
      event.preventDefault();
      if (!event.repeat) step(direction, 'keyboard');
    } else if (['Home', 'End'].includes(event.key) && config.isActive() && !zoomed() && alignForCapture()) {
      event.preventDefault();
      if (event.key === 'Home') n.beginning('keyboard'); else n.final('keyboard');
    }
  });

  return n;
}
