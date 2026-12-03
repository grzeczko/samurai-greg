export function focusQuestGame() {
  const target = document.getElementById('quest-section');
  const area = document.getElementById('quest-game');
  if (!target || !area) return;
  const headerHeight = document.querySelector('.portfolio-nav')?.getBoundingClientRect().height || 0;
  window.scrollTo({ top: Math.max(0, window.scrollY + target.getBoundingClientRect().top - headerHeight - 12), behavior: 'instant' });
  area.focus({ preventScroll: true });
}
