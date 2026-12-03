export function focusQuestGame() {
  const area = document.getElementById('quest-game');
  const briefing = area?.closest('.game-shell--mobile.game-shell--landscape.game-phase-objective')
    ?.querySelector('.game-stage-shell__frame');
  const target = briefing ?? document.getElementById('quest-section');
  if (!target || !area) return;
  const headerHeight = document.querySelector('.portfolio-nav')?.getBoundingClientRect().height || 0;
  window.scrollTo({ top: Math.max(0, window.scrollY + target.getBoundingClientRect().top - headerHeight - 12), behavior: 'instant' });
  area.focus({ preventScroll: true });
}
