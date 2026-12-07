export function readCinematicStop() {
  const stop = window.history.state?.cinematicStop;
  return Number.isInteger(stop) && stop >= 0 ? stop : 0;
}

export function saveCinematicStop(stop, entry = window.history.state?.key ?? 'default') {
  const { history } = window;
  if ((history.state?.key ?? 'default') !== entry || readCinematicStop() === stop) return;
  try {
    history.replaceState({ ...history.state, cinematicStop: stop }, '');
  } catch { /* Navigation still works if the browser rejects a history update. */ }
}
