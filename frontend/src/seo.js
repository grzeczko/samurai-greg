import { PROFESSIONAL_TITLE } from './components/gameHeaderCopy.js';
import { pressPage } from './data/pressPage.js';
import { resumeData, resumeLinks } from './data/resumeData.js';

const SITE_URL = resumeLinks.interactiveResume;
const DEFAULT_IMAGE = {
  url: `${SITE_URL}/samurai-greg-social.jpg`,
  alt: 'Samurai Greg and the illuminated Golden Résumé beside Gregory W. Rzeczko’s name and professional title',
};
const IMAGE_WIDTH = '1200';
const IMAGE_HEIGHT = '630';
const DEFAULT_TITLE = 'Samurai Greg — The Quest for the Golden Résumé';
const DEFAULT_DESCRIPTION = `An interactive résumé and cinematic adventure showcasing ${resumeData.name}, ${PROFESSIONAL_TITLE}.`;

const routeMeta = {
  '/': {
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    path: '/',
    type: 'website',
    keywords: [
      'interactive resume',
      'playable portfolio',
      'software engineer portfolio',
      'React Phaser portfolio',
      'gamified resume',
      'Phaser game portfolio',
      'interactive developer portfolio',
      'creative software engineer portfolio',
      'React Laravel portfolio',
      'Samurai Greg',
      'samurai resume game'
    ]
  },
  '/home': {
    title: 'Gregory Rzeczko | Software Engineer Portfolio Gateway',
    description: 'Entry point to Samurai Greg, an interactive software engineer portfolio experience built with React, Phaser, and Laravel.',
    path: '/home',
    type: 'website'
  },
  '/resume': {
    title: `${resumeData.name} — Professional Résumé`,
    description: `Résumé of ${resumeData.name}, ${PROFESSIONAL_TITLE}, with React, Laravel, cloud, AI, and full-stack delivery experience.`,
    path: '/resume',
    type: 'profile',
    image: {
      url: `${SITE_URL}/gregory-rzeczko-resume-social.jpg`,
      alt: 'Gregory W. Rzeczko, Principal Software Architect & Engineer. Professional résumé at Rzeczko.com.',
    }
  },
  '/press': pressPage,
  '/hall-of-fame': {
    title: 'Hall of Fame | Samurai Greg',
    description: 'Honoring the warriors who defeated the Demon Samurai and recovered the Golden Résumé. Explore the Samurai Greg quest rankings.',
    path: '/hall-of-fame',
    type: 'website'
  },
  '/contact': {
    title: 'Contact Gregory Rzeczko | Interactive Portfolio',
    description: 'Contact Gregory Rzeczko about software engineering, architecture leadership, product builds, and full-stack collaborations.',
    path: '/contact',
    type: 'website'
  }
};

export function canonicalUrl(path = '/') {
  if (!path || path === '/') {
    return SITE_URL;
  }

  return `${SITE_URL}${path}`;
}

export function getRouteMeta(pathname) {
  return routeMeta[pathname.replace(/\/$/, '') || '/'] ?? routeMeta['/'];
}

export function getSeoTags(meta) {
  const url = canonicalUrl(meta.path);
  const image = meta.image ?? DEFAULT_IMAGE;

  return [
    ['name', 'description', meta.description],
    ['name', 'robots', 'index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1'],
    ['name', 'keywords', (meta.keywords ?? routeMeta['/'].keywords).join(', ')],
    ['property', 'og:title', meta.title],
    ['property', 'og:description', meta.description],
    ['property', 'og:image', image.url],
    ['property', 'og:image:type', 'image/jpeg'],
    ['property', 'og:image:width', IMAGE_WIDTH],
    ['property', 'og:image:height', IMAGE_HEIGHT],
    ['property', 'og:image:alt', image.alt],
    ['property', 'og:type', meta.type],
    ['property', 'og:url', url],
    ['property', 'og:site_name', 'Rzeczko.com'],
    ['name', 'twitter:card', 'summary_large_image'],
    ['name', 'twitter:title', meta.title],
    ['name', 'twitter:description', meta.description],
    ['name', 'twitter:image', image.url],
    ['name', 'twitter:image:alt', image.alt],
  ];
}

function setMeta(name, content, attribute = 'name') {
  let tag = document.head.querySelector(`meta[${attribute}="${name}"]`);

  if (!tag) {
    tag = document.createElement('meta');
    tag.setAttribute(attribute, name);
    document.head.appendChild(tag);
  }

  tag.setAttribute('content', content);
}

function setLink(rel, href) {
  let tag = document.head.querySelector(`link[rel="${rel}"]`);

  if (!tag) {
    tag = document.createElement('link');
    tag.setAttribute('rel', rel);
    document.head.appendChild(tag);
  }

  tag.setAttribute('href', href);
}

function buildStructuredData(meta) {
  const pageUrl = canonicalUrl(meta.path);

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Person',
        '@id': `${SITE_URL}#person`,
        name: 'Gregory Rzeczko',
        alternateName: 'Samurai Greg',
        jobTitle: PROFESSIONAL_TITLE,
        description: DEFAULT_DESCRIPTION,
        url: SITE_URL,
        image: DEFAULT_IMAGE.url,
        sameAs: [resumeLinks.github, resumeLinks.linkedIn, resumeLinks.stackOverflow],
        homeLocation: {
          '@type': 'Place',
          name: 'Nashville, TN'
        },
        knowsAbout: [
          'Full-stack engineering',
          'React',
          'Phaser',
          'Laravel',
          'JavaScript',
          'Cloud architecture',
          'Game-inspired portfolio design'
        ]
      },
      {
        '@type': 'WebSite',
        '@id': `${SITE_URL}#website`,
        url: SITE_URL,
        name: 'Rzeczko.com',
        description: DEFAULT_DESCRIPTION,
        publisher: {
          '@id': `${SITE_URL}#person`
        }
      },
      {
        '@type': 'CreativeWork',
        '@id': `${pageUrl}#creativework`,
        url: pageUrl,
        name: meta.title,
        description: meta.description,
        creator: {
          '@id': `${SITE_URL}#person`
        },
        genre: ['Interactive resume', 'Playable portfolio', 'Software engineer portfolio'],
        keywords: meta.keywords ?? routeMeta['/'].keywords,
        image: (meta.image ?? DEFAULT_IMAGE).url,
        isPartOf: {
          '@id': `${SITE_URL}#website`
        }
      },
      {
        '@type': 'SoftwareApplication',
        '@id': `${SITE_URL}#app`,
        name: 'Samurai Greg and the Quest for the Golden Resume',
        applicationCategory: 'PortfolioApplication',
        operatingSystem: 'Web',
        url: SITE_URL,
        image: DEFAULT_IMAGE.url,
        description: 'A cinematic interactive portfolio game built with React, Phaser, and Laravel featuring resume power-ups, boss battles, and a Hall of Fame leaderboard.',
        author: {
          '@id': `${SITE_URL}#person`
        },
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'USD'
        },
        softwareRequirements: 'JavaScript enabled browser',
        creator: {
          '@id': `${SITE_URL}#person`
        }
      }
    ]
  };
}

export function applySeoForRoute(pathname) {
  const meta = getRouteMeta(pathname);
  document.title = meta.title;
  setLink('canonical', canonicalUrl(meta.path));
  for (const [attribute, name, content] of getSeoTags(meta)) setMeta(name, content, attribute);

  let structuredDataScript = document.head.querySelector('script[data-seo="structured-data"]');

  if (!structuredDataScript) {
    structuredDataScript = document.createElement('script');
    structuredDataScript.type = 'application/ld+json';
    structuredDataScript.dataset.seo = 'structured-data';
    document.head.appendChild(structuredDataScript);
  }

  structuredDataScript.textContent = JSON.stringify(buildStructuredData(meta));
}