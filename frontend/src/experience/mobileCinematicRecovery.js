export const mobileRecoveryKey = 'samurai-greg-cinematic-recovery-v1';

const heartbeatMs = 12_000;
export function readMobileRecovery(view, key, now = Date.now()) {
  const profiles = ['balanced', 'low', 'static'];
  const states = ['active', 'background', 'exit', 'complete'];
  let previous = null;
  try {
    const value = JSON.parse(view.sessionStorage.getItem(key));
    if (value?.version === 1 && typeof value.session === 'string' &&
        profiles.includes(value.profile) && states.includes(value.state) &&
        Number.isInteger(value.chapter) && value.chapter >= 0 && value.chapter <= 7 &&
        Number.isInteger(value.interruptions) && value.interruptions >= 0 && value.interruptions <= 2 &&
        Number.isFinite(value.lastActiveAt) && now - value.lastActiveAt >= 0 &&
        now - value.lastActiveAt <= 30 * 60_000) previous = value;
  } catch { /* Session storage may be unavailable or evicted. */ }

  const navigation = view.performance.getEntriesByType?.('navigation')[0]?.type;
  const suspected = previous?.state === 'active' &&
    (navigation === 'reload' || navigation === 'navigate') &&
    now - previous.lastActiveAt <= 35_000;
  const interruptions = Math.min(2, (previous?.interruptions ?? 0) + Number(suspected));
  const profile = interruptions >= 2 ? 'static' : interruptions === 1 ? 'low' : previous?.profile ?? 'balanced';
  return { previous, suspected, interruptions, profile };
}

export function createMobileCinematicRecovery(view, now = Date.now) {
  const { previous, suspected, interruptions, profile } = readMobileRecovery(view, mobileRecoveryKey, now());
  const marker = {
    version: 1, profile, session: view.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2),
    chapter: suspected ? previous.chapter : 0, lastActiveAt: previous?.lastActiveAt ?? now(),
    state: 'exit', interruptions,
  };
  let stageActive = false, pagePresent = true, completed = false;

  function write(state) {
    marker.state = state;
    if (state === 'active') marker.lastActiveAt = now();
    try { view.sessionStorage.setItem(mobileRecoveryKey, JSON.stringify(marker)); }
    catch { /* On storage failure the cinematic can still use its normal profile. */ }
  }

  function sync() {
    if (!pagePresent) return;
    const state = completed ? 'complete' : !stageActive ? 'exit' : view.document.hidden ? 'background' : 'active';
    if (state !== marker.state) write(state);
  }

  return {
    profile, interruptions,
    connect() {
      pagePresent = true;
      // Consume startup evidence immediately, including when static mode mounts no renderer.
      sync();
      write(marker.state);
      const visibility = () => sync();
      const pagehide = event => {
        pagePresent = false;
        write(completed ? 'complete' : event.persisted ? 'background' : 'exit');
      };
      const pageshow = () => { pagePresent = true; sync(); };
      view.document.addEventListener('visibilitychange', visibility);
      view.addEventListener('pagehide', pagehide);
      view.addEventListener('pageshow', pageshow);
      const timer = view.setInterval(() => {
        if (pagePresent && stageActive && !completed && !view.document.hidden) write('active');
      }, heartbeatMs);
      return () => {
        view.clearInterval(timer);
        view.document.removeEventListener('visibilitychange', visibility);
        view.removeEventListener('pagehide', pagehide);
        view.removeEventListener('pageshow', pageshow);
        stageActive = false;
        if (pagePresent) write(completed ? 'complete' : 'exit');
      };
    },
    setStageActive(value) { stageActive = value; sync(); },
    settle(chapter) {
      if (marker.chapter === chapter) return;
      marker.chapter = chapter;
      if (marker.state === 'active') write('active');
    },
    finish() { completed = true; sync(); },
    replay() { completed = false; marker.chapter = 0; sync(); },
    exit() { stageActive = false; sync(); },
    choose(next) {
      marker.profile = next;
      marker.interruptions = 0;
      marker.chapter = 0;
      marker.lastActiveAt = now();
      completed = false;
      stageActive = false;
      write('exit');
    },
  };
}
