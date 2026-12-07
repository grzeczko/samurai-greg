import { mobileRecoveryKey, readMobileRecovery } from '../src/experience/mobileCinematicRecovery.js';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { canonicalUrl, getRouteMeta, getSeoTags, buildStructuredData, routes } from '../src/seo.js';
import { privacySections } from '../src/data/privacyNotice.js';
import { resumeData } from '../src/data/resumeData.js';
import { recognitionByDate, formatPublicationDate } from '../src/data/recognition.js';

import { selectRenderingProfile, mobileIntroPreference, reducedMotionQuery } from '../src/experience/renderingProfile.js';

const escape = value => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const seoBlock = /<!-- route-seo:start -->[\s\S]*?<!-- route-seo:end -->/;
const link = (href, text) => `<a href="${escape(href)}">${escape(text)}</a>`;
const preload = (file, type, extra = '') =>
  `<link rel="preload" as="${type}" href="${escape(file)}"${extra} />`;
const list = items => `<ul>${items.map(item => `<li>${escape(item)}</li>`).join('')}</ul>`;

function withRouteSeo(html, path, routeAssets = []) {
  const meta = getRouteMeta(path);
  const data = buildStructuredData(meta);
  const hero = {
    '/press': recognitionByDate[0]?.image?.src,
  }[path];
  const lines = [
    '<!-- route-seo:start -->',
    `<title>${escape(meta.title)}</title>`,
    `<link rel="canonical" href="${canonicalUrl(meta.path)}" />`,
    ...getSeoTags(meta).map(([attribute, name, content]) =>
      `<meta ${attribute}="${name}" content="${escape(content)}" />`),
    hero && preload(hero, 'image', ' fetchpriority="high"'),
    ...(path === '/hall-of-fame' ? [
      preload('/chronicle/temple-900.webp', 'image', ' fetchpriority="high" media="(width <= 767px)"'),
      preload('/parallax/mobile/s6_06_temple_gate_stairs.webp', 'image', ' fetchpriority="high" media="(width > 767px)"'),
    ] : []),
    ...routeAssets,
    data && `<script type="application/ld+json" data-seo="structured-data">${JSON.stringify(data).replaceAll('<', '\\u003c')}</script>`,
    '<!-- route-seo:end -->',
  ];
  return html.replace(seoBlock, () => lines.filter(Boolean).join('\n    '));
}

function resumeFallback(downloads) {
  const experience = ({ company, title, dates, location, bullets }) => `
    <article><h3>${escape(company)}</h3>
    <p>${escape(title)} · ${escape(dates)} · ${escape(location)}</p>${list(bullets)}</article>`;
  return `
    <p>${downloads.map(({ href, label }) => link(href, label)).join(' · ')}</p>
    <ul>${resumeData.contactRows.flat().map(({ text, href }) => `<li>${href ? link(href, text) : escape(text)}</li>`).join('')}</ul>
    <h2>Professional Summary</h2><p>${escape(resumeData.summary)}</p>
    <h2>Technical Expertise</h2>${resumeData.coreTechnologies.map(({ label, technologies }) =>
      `<h3>${escape(label)}</h3>${list(technologies)}`).join('')}
    <h2>Professional Experience</h2>${resumeData.professionalExperience.map(experience).join('')}
    <h2>Earlier Experience</h2>${resumeData.earlierExperience.map(experience).join('')}
    <h2>Additional Roles (Selected)</h2>${resumeData.additionalRoles.map(({ title, text, bullets }) =>
      `${title ? `<h3>${escape(title)}</h3>` : ''}${text ? `<p>${escape(text)}</p>` : ''}${bullets ? list(bullets) : ''}`).join('')}
    <h2>Education</h2>${resumeData.education.map(({ institution, program, dates, detail }) =>
      `<h3>${escape(institution)}</h3><p>${escape(program)} · ${escape(dates)}</p>${detail ? `<p>${escape(detail)}</p>` : ''}`).join('')}
    <h2>Selected Achievements</h2>${list(resumeData.selectedAchievements)}
    <p>${escape(resumeData.references)}</p>`;
}

function withFallbackBody(html, path, downloads) {
  const meta = getRouteMeta(path);
  const extra = {
    '/resume': () => resumeFallback(downloads),
    '/press': () => recognitionByDate.map(entry => `<article>
      <h2>${escape(entry.title)}</h2>
      <p>${escape(entry.publication)} · <time datetime="${entry.publishedOn}">${formatPublicationDate(entry.publishedOn)}</time></p>
      <p>${escape(entry.description)}</p>
      <p>${link(entry.url, `Read the article on ${entry.publication}`)}</p>
    </article>`).join(''),
    '/hall-of-fame': () => '<h2>Quest Rankings</h2><p>Ranked by fastest official time, measured through the defeat of the Demon Samurai. Enable JavaScript to load the current rankings.</p>',
    '/privacy': () => privacySections.map(({ heading, text }) => `<h2>${escape(heading)}</h2><p>${escape(text)}</p>`).join('')
      + `<h2>Privacy questions</h2><p>${link('/contact', 'Contact Gregory Rzeczko')} with questions about this notice or your data.</p>`,
    '/contact': () => '<p>Enable JavaScript to use the contact form.</p>',
  };
  const nav = [
    ['/', 'Samurai Greg'], ['/resume', 'Résumé'], ['/press', 'Press & Recognition'],
    ['/hall-of-fame', 'Hall of Fame'], ['/contact', 'Contact'], ['/privacy', 'Privacy'], ['/#quest-section', 'Play Game'],
  ].map(([href, label]) => link(href, label));

  return html.replace(/<noscript>[\s\S]*?<\/noscript>/, () => `<noscript>
    <header><nav aria-label="Primary">${nav.join(' · ')}</nav></header>
    <main>
      <h1>${escape(meta.heading)}</h1>
      <p>${escape(meta.description)}</p>
      ${extra[path]?.() ?? ''}
    </main>
    </noscript>`);
}

function routeDependencies(bundle, name) {
  const chunks = Object.values(bundle);
  const chunk = chunks.find(item => item.type === 'chunk' && item.name === name);
  if (!chunk) return [];
  const modules = [chunk, ...chunk.imports.map(file => bundle[file]).filter(item => item && !item.isEntry)];
  const css = new Set(modules.flatMap(module => [...(module.viteMetadata?.importedCss ?? [])]));
  return [
    ...modules.map(module => `<link rel="modulepreload" href="/${module.fileName}" />`),
    ...[...css].map(file => preload('/' + file, 'style')),
  ];
}

function withOpeningPreloads(html, bundle) {
  const dependencies = routeDependencies(bundle, 'ParallaxExperience');
  const cinematic = routeDependencies(bundle, 'CinematicHome');
  if (!dependencies.length) return html;
  const script = `<script>
    {
      const selectProfile = ${selectRenderingProfile.toString()};
      const profile = selectProfile(window);
      let animated = profile === 'desktop' || !matchMedia(${JSON.stringify(reducedMotionQuery)}).matches;
      if (profile !== 'desktop') {
        const readRecovery = ${readMobileRecovery.toString()};
        animated &&= readRecovery(window, ${JSON.stringify(mobileRecoveryKey)}).profile !== 'static';
        try { animated &&= localStorage.getItem(${JSON.stringify(mobileIntroPreference)}) !== 'static'; } catch {}
      }
      const template = document.createElement('template');
      template.innerHTML = ${JSON.stringify(cinematic.join(''))} + (animated ? ${JSON.stringify(dependencies.join(''))} : '');
      document.head.append(template.content);
    }
    </script>`;
  return html.replace('<!-- route-seo:start -->', () => `${script}
    <!-- route-seo:start -->`);
}

export function routeHtml() {
  return {
    name: 'route-html',
    transformIndexHtml: html => withRouteSeo(html, '/'),
    writeBundle: {
      order: 'post',
      handler({ dir }, bundle) {
        const source = readFileSync(resolve(dir, 'index.html'), 'utf8');
        writeFileSync(resolve(dir, 'index.html'), withOpeningPreloads(source, bundle));
        const files = Object.keys(bundle);
        const downloads = ['pdf', 'docx'].map(extension => {
          const filename = files.find(file => file.startsWith('assets/Gregory_Rzeczko_Resume_') && file.endsWith(`.${extension}`));
          if (!filename) this.error(`Missing résumé download (.${extension})`);
          return { href: `/${filename}`, label: `Download ${extension.toUpperCase()} résumé` };
        });
        for (const path of Object.keys(routes).filter(path => path !== '/')) {
          const chunkName = { '/press': 'PressPage', '/hall-of-fame': 'HallOfFamePage' }[path];
          const routeAssets = chunkName ? routeDependencies(bundle, chunkName) : [];
          writeFileSync(resolve(dir, `${path.slice(1)}.html`), withFallbackBody(withRouteSeo(source, path, routeAssets), path, downloads));
        }

        const urls = Object.entries(routes).filter(([, meta]) => !meta.noindex)
          .map(([path, { lastModified }]) => `  <url><loc>${escape(canonicalUrl(path))}</loc><lastmod>${lastModified}</lastmod></url>`);
        writeFileSync(resolve(dir, 'sitemap.xml'), [
          '<?xml version="1.0" encoding="UTF-8"?>',
          '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
          ...urls,
          '</urlset>',
          '',
        ].join('\n'));
      },
    },
  };
}
