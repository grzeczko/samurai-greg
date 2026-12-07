import { getRouteMeta } from '../seo.js';

// Promote new campaign labels here before publishing links that use them.
const campaignValues = {
  utm_source: ['linkedin', 'github', 'phaser_news', 'awwwards', 'css_design_awards'],
  utm_medium: ['social', 'referral'],
  utm_campaign: ['samurai_greg', 'portfolio', 'press'],
  utm_content: ['profile', 'readme', 'article', 'listing'],
};

export function analyticsPage({ pathname, search }, origin) {
  const route = getRouteMeta(pathname);
  if (!route.path) return null;
  const query = new URLSearchParams(search);
  const location = new URL(route.path, origin);
  for (const [key, values] of Object.entries(campaignValues)) {
    const value = query.get(key)?.toLowerCase();
    if (values.includes(value)) location.searchParams.set(key, value);
  }
  return { page_path: route.path, page_title: route.title, page_location: location.href };
}

export function analyticsReferrer(value, origin) {
  try {
    const url = new URL(value);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return '';
    if (url.origin === origin) {
      const { path } = getRouteMeta(url.pathname);
      return path ? new URL(path, origin).href : origin + '/';
    }
    // Refer only to public hostnames, without arbitrary subdomains or URL paths.
    const publicSources = {
      'www.google.com': 'https://www.google.com/',
      'google.com': 'https://www.google.com/',
      'www.linkedin.com': 'https://www.linkedin.com/',
      'linkedin.com': 'https://www.linkedin.com/',
      'www.github.com': 'https://github.com/',
      'github.com': 'https://github.com/',
      'www.phaser.io': 'https://phaser.io/',
      'phaser.io': 'https://phaser.io/',
      'www.awwwards.com': 'https://www.awwwards.com/',
      'awwwards.com': 'https://www.awwwards.com/',
      'www.cssdesignawards.com': 'https://www.cssdesignawards.com/',
      'cssdesignawards.com': 'https://www.cssdesignawards.com/',
      'www.bing.com': 'https://www.bing.com/',
      'duckduckgo.com': 'https://duckduckgo.com/',
      'l.facebook.com': 'https://www.facebook.com/',
      't.co': 'https://t.co/',
    };
    return Object.hasOwn(publicSources, url.hostname) && !url.port ? publicSources[url.hostname] : '';
  } catch {
    return '';
  }
}
