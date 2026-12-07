import { chapterNames } from '../data/chapterNames.js';
import { analytics } from '../services/analyticsService.js';

const chapterFields = chapter => ({ chapter_number: chapter, chapter_name: chapterNames[chapter - 1] });

export function createCinematicAnalytics(service = analytics, now = () => performance.now()) {
  let journey;

  function start(source, profile, started = now()) {
    const token = service.token();
    if (token === null) return false;
    if (journey?.token === token) return true;
    journey = { token, started, last: null, viewed: new Set(), read: new Set(), once: new Set() };
    service.track('cinematic_start', { entry_source: source, rendering_profile: profile });
    return true;
  }

  return {
    reset() { journey = null; },
    request(method, from) {
      const token = service.token();
      return token === null ? null : { method, from, token, start: now() };
    },
    settle(chapter, action, profile) {
      if (!action || action.token !== service.token()) return;
      if (!journey || journey.token !== action.token) {
        if (!chapter) return;
        start(action.method === 'begin_journey' ? action.method : 'chapter_navigation', profile, action.start);
      }
      if (chapter === journey.last) return;
      if (action.from !== chapter && action.method !== 'begin_journey') {
        service.track('chapter_navigation', {
          from_chapter: action.from, to_chapter: chapter, navigation_method: action.method,
        });
      }
      journey.last = chapter;
      if (chapter) {
        journey.viewed.add(chapter);
        service.track('chapter_view', chapterFields(chapter));
      }
    },
    read(chapter, profile) {
      if (!start('chapter_folio', profile)) return;
      journey.read.add(chapter);
      service.track('chapter_read', chapterFields(chapter));
    },
    draw(profile) {
      if (start('sword', profile)) service.track('sword_draw');
    },
    complete() {
      if (!journey || journey.token !== service.token()) return;
      service.once(journey.once, 'complete', 'cinematic_complete', {
        chapters_viewed: journey.viewed.size,
        chapters_read: journey.read.size,
        elapsed_time_ms: Math.round(now() - journey.started),
      });
    },
  };
}
