import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { canonicalUrl, getRouteMeta, getSeoTags } from '../src/seo.js';

const escapeHtml = value => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const seoBlock = /<!-- route-seo:start -->[\s\S]*?<!-- route-seo:end -->/;

function withRouteSeo(html, path) {
  const meta = getRouteMeta(path);
  const lines = [
    '<!-- route-seo:start -->',
    `<title>${escapeHtml(meta.title)}</title>`,
    `<link rel="canonical" href="${canonicalUrl(meta.path)}" />`,
    ...getSeoTags(meta).map(([attribute, name, content]) =>
      `<meta ${attribute}="${name}" content="${escapeHtml(content)}" />`),
    '<!-- route-seo:end -->',
  ];
  return html.replace(seoBlock, () => lines.join('\n    '));
}

function withFallbackBody(html, path) {
  const meta = getRouteMeta(path);
  return html.replace(/<noscript>[\s\S]*?<\/noscript>/, () => `<noscript>
      <h1>${escapeHtml(meta.heading ?? meta.title)}</h1>
      <p>${escapeHtml(meta.description)}</p>
      <p><a href="/">Visit the Samurai Greg homepage</a></p>
    </noscript>`);
}

// Write real pages for Apache so crawler previews work before the SPA executes.
export function routeHtml() {
  return {
    name: 'route-html',
    transformIndexHtml: html => withRouteSeo(html, '/'),
    writeBundle: {
      order: 'post',
      handler({ dir }) {
        const source = readFileSync(resolve(dir, 'index.html'), 'utf8');
        for (const page of ['press', 'resume']) {
          const path = `/${page}`;
          writeFileSync(resolve(dir, `${page}.html`), withFallbackBody(withRouteSeo(source, path), path));
        }
      },
    },
  };
}
