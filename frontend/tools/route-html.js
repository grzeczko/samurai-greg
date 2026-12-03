import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { canonicalUrl, getRouteMeta, getSeoTags, buildStructuredData, routes } from '../src/seo.js';
import { resumeData } from '../src/data/resumeData.js';
import { recognitionByDate, formatPublicationDate } from '../src/data/recognition.js';

const escape = value => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const seoBlock = /<!-- route-seo:start -->[\s\S]*?<!-- route-seo:end -->/;
const link = (href, text) => `<a href="${escape(href)}">${escape(text)}</a>`;
const list = items => `<ul>${items.map(item => `<li>${escape(item)}</li>`).join('')}</ul>`;

function withRouteSeo(html, path) {
  const meta = getRouteMeta(path);
  const data = buildStructuredData(meta);
  const hero = {
    '/press': recognitionByDate[0]?.image?.src,
    '/hall-of-fame': '/parallax/mobile/s6_06_temple_gate_stairs.webp',
  }[path];
  const lines = [
    '<!-- route-seo:start -->',
    `<title>${escape(meta.title)}</title>`,
    `<link rel="canonical" href="${canonicalUrl(meta.path)}" />`,
    ...getSeoTags(meta).map(([attribute, name, content]) =>
      `<meta ${attribute}="${name}" content="${escape(content)}" />`),
    hero && `<link rel="preload" as="image" href="${escape(hero)}" fetchpriority="high" />`,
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
    '/contact': () => '<p>Enable JavaScript to use the contact form.</p>',
  };
  const nav = [
    ['/', 'Samurai Greg'], ['/resume', 'Résumé'], ['/press', 'Press & Recognition'],
    ['/hall-of-fame', 'Hall of Fame'], ['/contact', 'Contact'], ['/#quest-section', 'Play Game'],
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

export function routeHtml() {
  return {
    name: 'route-html',
    transformIndexHtml: html => withRouteSeo(html, '/'),
    writeBundle: {
      order: 'post',
      handler({ dir }, bundle) {
        const source = readFileSync(resolve(dir, 'index.html'), 'utf8');
        const files = Object.keys(bundle);
        const downloads = ['pdf', 'docx'].map(extension => {
          const filename = files.find(file => file.startsWith('assets/Gregory_Rzeczko_Resume_') && file.endsWith(`.${extension}`));
          if (!filename) this.error(`Missing résumé download (.${extension})`);
          return { href: `/${filename}`, label: `Download ${extension.toUpperCase()} résumé` };
        });
        for (const path of Object.keys(routes).filter(path => path !== '/')) {
          writeFileSync(resolve(dir, `${path.slice(1)}.html`), withFallbackBody(withRouteSeo(source, path), path, downloads));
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
