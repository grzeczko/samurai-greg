export function focusQuestGame() {
  const target = document.getElementById('quest-section');
  const area = document.getElementById('quest-game');
  if (!target || !area) return;
  const headerHeight = document.querySelector('.portfolio-nav')?.getBoundingClientRect().height || 0;
  const fillsViewport = window.matchMedia('(max-height: 600px)').matches
    && area.closest('.game-shell--mobile.game-shell--landscape:is(.game-phase-playing, .game-phase-portal)');
  const gap = fillsViewport ? 0 : 12;
  window.scrollTo({ top: Math.max(0, window.scrollY + target.getBoundingClientRect().top - headerHeight - gap), behavior: 'instant' });
  area.focus({ preventScroll: true });
}
