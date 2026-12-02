import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pressPage } from '../src/data/pressPage.js';

const escapeHtml = value => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

// Give link preview crawlers route metadata before the SPA executes.
export function pressHtml() {
  return {
    name: 'press-route-html',
    apply: 'build',
    writeBundle: {
      order: 'post',
      handler({ dir }) {
        const source = readFileSync(resolve(dir, 'index.html'), 'utf8');
        const canonical = 'https://rzeczko.com' + pressPage.path;
        const html = source
          .replace(/<title>[^<]*<\/title>/, `<title>${escapeHtml(pressPage.title)}</title>`)
          .replace(/(<link rel="canonical" href=")[^"]*"/, `$1${canonical}"`)
          .replace(/(<meta (?:name|property)="(?:description|og:description|twitter:description)" content=")[^"]*"/g, `$1${escapeHtml(pressPage.description)}"`)
          .replace(/(<meta (?:name|property)="(?:og:title|twitter:title)" content=")[^"]*"/g, `$1${escapeHtml(pressPage.title)}"`)
          .replace(/(<meta property="og:url" content=")[^"]*"/, `$1${canonical}"`);
        writeFileSync(resolve(dir, 'press.html'), html);
      },
    },
  };
}
