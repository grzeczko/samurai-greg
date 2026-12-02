import { CHAPTERS } from '../src/data/cinematicStory.js';

const escape = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

export function cinematicHtml() {
  return {
    name: 'cinematic-transcript',
    transformIndexHtml(html) {
      const transcript = CHAPTERS.map(({ numeral, title, place, quote, paragraphs, motto, closing }) => `<section>
        <h2>Chapter ${numeral} · ${escape(title)}</h2>
        <p>${escape(place)}</p>
        <blockquote>“${escape(quote)}”</blockquote>
        ${[...paragraphs, motto, closing].filter(Boolean).map(text => `<p>${escape(text)}</p>`).join('')}
      </section>`).join('\n');
      return html.replace('<!-- cinematic-transcript -->', transcript);
    },
  };
}
