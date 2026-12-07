import { GAME_HEADER_COPY, PROFESSIONAL_TITLE } from './components/gameHeaderCopy.js';
import { pressPage } from './data/pressPage.js';
import { resumeData, resumeLinks } from './data/resumeData.js';

const SITE_URL = resumeLinks.interactiveResume;
const personId = `${SITE_URL}/#person`;
const websiteId = `${SITE_URL}/#website`;

const image = (filename, alt) => ({ url: `${SITE_URL}/${filename}.jpg`, alt });
const homepageImage = image('samurai-greg-social',
  'Samurai Greg and the illuminated Golden Résumé beside Gregory W. Rzeczko’s name and professional title');

export const routes = {
  '/': {
    title: `Gregory Rzeczko — ${PROFESSIONAL_TITLE}`,
    description: 'Meet Gregory Rzeczko, a principal software architect and engineer in Nashville. Read his professional résumé or explore his career in the Samurai Greg browser game.',
    heading: 'Samurai Greg and the Quest for the Golden Résumé',
    type: 'website',
    lastModified: '2026-12-02',
  },
  '/home': {
    title: 'Gregory Rzeczko — Portfolio Gateway',
    description: 'Enter Samurai Greg, Gregory Rzeczko’s interactive software engineering portfolio and résumé game.',
    heading: GAME_HEADER_COPY.identity,
    type: 'website',
    noindex: true,
  },
  '/resume': {
    title: `${resumeData.name} — Professional Résumé`,
    description: 'Explore Gregory W. Rzeczko’s experience in enterprise software architecture, full-stack engineering, AWS, Azure, AI integrations and Model Context Protocol development.',
    heading: resumeData.name,
    type: 'profile',
    lastModified: '2026-12-02',
    image: image('gregory-rzeczko-resume-social',
      'Gregory W. Rzeczko, Principal Software Architect & Engineer. Professional résumé at Rzeczko.com.'),
  },
  '/press': {
    ...pressPage,
    lastModified: '2026-12-02',
    title: 'Gregory Rzeczko & Samurai Greg — Press & Recognition',
    description: 'Read Phaser News coverage of Samurai Greg, Gregory Rzeczko’s playable résumé built with Phaser 4 and Laravel.',
    image: image('samurai-greg-press-social', 'Press & Recognition for Samurai Greg alongside Phaser gameplay'),
  },
  '/hall-of-fame': {
    title: 'Samurai Greg Hall of Fame — Quest Rankings',
    description: 'See the Samurai Greg leaderboard honoring players who defeated the Demon Samurai and recovered the Golden Résumé.',
    heading: 'Hall of Fame',
    lastModified: '2026-12-02',
    type: 'website',
    image: image('samurai-greg-hall-of-fame-social', 'Samurai Greg Hall of Fame with artwork of the Golden Résumé'),
  },
  '/privacy': {
    title: 'Privacy Notice — Rzeczko.com',
    description: 'Read about optional usage analytics, analytics choices, and Hall of Fame and contact form data on Rzeczko.com.',
    heading: 'Privacy notice',
    type: 'website',
    lastModified: '2026-12-06',
  },
  '/contact': {
    title: 'Contact Gregory Rzeczko — Software Architect & Engineer',
    description: 'Contact Gregory Rzeczko in Nashville about software architecture, engineering leadership and full-stack projects.',
    heading: 'Let’s Connect',
    lastModified: '2026-12-02',
    type: 'website',
  },
};

const missingPage = {
  title: 'Page not found — Rzeczko.com',
  heading: 'Page not found',
  description: 'This page could not be found. Visit the portfolio or view the professional résumé.',
  noindex: true,
};

export function canonicalUrl(path = '/') {
  return `${SITE_URL}${path}`;
}

export function getRouteMeta(pathname) {
  const path = pathname.replace(/\/$/, '').toLowerCase() || '/';
  return Object.hasOwn(routes, path) ? { ...routes[path], path } : missingPage;
}

export function getSeoTags(meta) {
  const tags = [
    ['name', 'description', meta.description],
    ['name', 'robots', meta.noindex ? 'noindex,follow' : 'index,follow,max-image-preview:large'],
  ];
  if (!meta.path) return tags;

  const preview = meta.image ?? homepageImage;
  return [...tags,
    ['property', 'og:title', meta.title],
    ['property', 'og:description', meta.description],
    ['property', 'og:image', preview.url],
    ['property', 'og:image:type', 'image/jpeg'],
    ['property', 'og:image:width', '1200'],
    ['property', 'og:image:height', '630'],
    ['property', 'og:image:alt', preview.alt],
    ['property', 'og:type', meta.type],
    ['property', 'og:url', canonicalUrl(meta.path)],
    ['property', 'og:site_name', 'Rzeczko.com'],
    ['name', 'twitter:card', 'summary_large_image'],
    ['name', 'twitter:title', meta.title],
    ['name', 'twitter:description', meta.description],
    ['name', 'twitter:image', preview.url],
    ['name', 'twitter:image:alt', preview.alt],
  ];
}

export function buildStructuredData(meta) {
  if (meta.noindex) return null;
  const url = canonicalUrl(meta.path);
  const person = {
    '@type': 'Person',
    '@id': personId,
    name: resumeData.name,
    alternateName: [GAME_HEADER_COPY.identity, 'Samurai Greg'],
    jobTitle: PROFESSIONAL_TITLE,
    description: resumeData.summary,
    url: canonicalUrl('/resume'),
    sameAs: [resumeLinks.github, resumeLinks.linkedIn, resumeLinks.stackOverflow],
    homeLocation: { '@type': 'Place', name: 'Nashville, Tennessee' },
    knowsAbout: ['Enterprise software architecture', 'Full-stack engineering', 'Cloud architecture',
      'AWS', 'Azure', 'AI integrations', 'Model Context Protocol'],
  };
  const website = {
    '@type': 'WebSite',
    '@id': websiteId,
    url: canonicalUrl(),
    name: 'Rzeczko.com',
    publisher: { '@id': personId },
  };
  const page = {
    '@type': { '/resume': 'ProfilePage', '/contact': 'ContactPage', '/press': 'CollectionPage' }[meta.path] ?? 'WebPage',
    '@id': `${url}#webpage`,
    url,
    name: meta.title,
    description: meta.description,
    isPartOf: { '@id': websiteId },
  };
  if (meta.path === '/resume' || meta.path === '/contact') page.mainEntity = { '@id': personId };
  if (meta.path === '/') {
    page.mainEntity = {
      '@type': 'VideoGame',
      '@id': `${url}#game`,
      url: `${url}#quest-section`,
      name: meta.heading,
      image: `${SITE_URL}/samurai-greg-game-social.jpg`,
      gamePlatform: 'Web browser',
      creator: { '@id': personId },
    };
  }

  return { '@context': 'https://schema.org', '@graph': [person, website, page] };
}

export function applySeoForRoute(pathname) {
  const meta = getRouteMeta(pathname);
  document.title = meta.title;

  let canonical = document.head.querySelector('link[rel="canonical"]');
  if (meta.path) {
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.rel = 'canonical';
      document.head.appendChild(canonical);
    }
    canonical.href = canonicalUrl(meta.path);
  } else {
    canonical?.remove();
  }

  const tags = getSeoTags(meta);
  if (!meta.path) document.head.querySelectorAll('meta[property^="og:"], meta[name^="twitter:"]').forEach(tag => tag.remove());
  for (const [attribute, name, content] of tags) {
    let tag = document.head.querySelector(`meta[${attribute}="${name}"]`);
    if (!tag) {
      tag = document.createElement('meta');
      tag.setAttribute(attribute, name);
      document.head.appendChild(tag);
    }
    tag.content = content;
  }

  let script = document.head.querySelector('script[data-seo="structured-data"]');
  const data = buildStructuredData(meta);
  if (!data) {
    script?.remove();
    return;
  }
  if (!script) {
    script = document.createElement('script');
    script.type = 'application/ld+json';
    script.dataset.seo = 'structured-data';
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify(data);
}
