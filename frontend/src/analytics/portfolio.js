import { analytics } from '../services/analyticsService.js';

const projects = {
  'musicbattlex.com': 'music_battle_x',
  'www.musicbattlex.com': 'music_battle_x',
  'themusichutch.com': 'the_music_hutch',
  'www.themusichutch.com': 'the_music_hutch',
};

export function trackProject(href, sourceSurface) {
  const host = /^https?:\/\/([a-z.]+)\/?$/.exec(href)?.[1];
  if (host && Object.hasOwn(projects, host)) {
    analytics.track('project_link_click', { project_id: projects[host], source_surface: sourceSurface });
  }
}

export function trackPress(entry) {
  analytics.track('press_article_click', { publication: entry.publication, article_id: entry.id });
}
