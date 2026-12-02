import { CHAPTERS } from '../../data/cinematicStory.js';

const list = items => items.map(item => `<li>${item}</li>`).join('');

function chapterPanel({ numeral, title, place, quote, paragraphs, themes, skills, motto, closing, layout }) {
  const { width, height, inset, lift, padding, opacity, inline, portraitAlign = 'center' } = layout;
  return `<section class="chapter${inline ? ' chapter-inline' : ''}" data-chapter="${numeral}" aria-hidden="true" inert
    data-portrait-align="${portraitAlign}"
    style="--chapter-width: ${width}px; --chapter-height: ${height}cqh; --chapter-inset: ${inset}cqw; --chapter-lift: ${lift}cqh; --chapter-padding: ${padding}px; --chapter-opacity: ${opacity}">
    <div data-sg-overflow role="region" aria-label="${title}">
      <header class="chapter-heading">
        <div class="kicker">Chapter ${numeral}</div>
        <h2 class="title">${title}</h2>
        <div class="place">${place}</div>
      </header>
      <blockquote class="chapter-quote">“${quote}”</blockquote>
      <div class="chapter-story">
        ${paragraphs.map((paragraph, i) => `<p${i ? ' class="chapter-full"' : ''}>${paragraph}</p>`).join('')}
        ${motto ? `<p class="chapter-motto chapter-full">${motto}</p>` : ''}
        ${closing ? `<p class="chapter-motto chapter-full">${closing}</p>` : ''}
      </div>
      ${skills ? `<ol class="skills chapter-full" aria-label="Engineering disciplines">${list(skills)}</ol>` : ''}
      <ul class="dossier chapter-full" aria-label="Themes">${list(themes)}</ul>
    </div>
    <div class="chapter-actions">
      <button data-sg="read-story" type="button" aria-haspopup="dialog">Read full chapter</button>
      ${closing ? '<button data-sg="draw-sword" type="button" disabled>Draw your sword</button>' : ''}
    </div>
  </section>`;
}

export const template = `<div data-sg="loader" role="status" aria-live="polite">
  <div class="loader-inner">
    <div class="loader-mark">侍</div>
    <h2>SAMURAI GREG</h2>
    <div class="bar"><i data-sg="loadbar"></i></div>
  </div>
</div>
<dialog class="story-dialog" data-sg="story-dialog">
  <div class="story-reader-actions"><button data-sg="close-story" type="button" autofocus>Close chapter</button></div>
</dialog>

<div data-sg="scroller">
  <div data-sg="stage">


    <section data-sg="finale" aria-hidden="true" inert>
      <div class="finale-inner">
        <div class="kicker">THE QUEST FOR THE GOLDEN RÉSUMÉ</div>
        <h2>Your Journey Begins</h2>
        <p class="tag">The codices await. The Golden Résumé must be reclaimed. Step into the world of Samurai Greg and discover the experience, knowledge, and creativity behind the warrior.</p>
        <div class="finale-actions">
          <button data-sg="enter" type="button">Begin the Quest</button>
          <a data-sg="resume" href="/resume">View Résumé</a>
        </div>
        <button data-sg="replay" type="button">↺ Replay the story</button>
      </div>
    </section>

    <div data-sg="scene">
      <div data-sg="world" class="world"></div>
      <canvas data-sg="mist"></canvas>
      <div data-sg="cutGlow"></div>
      <div data-sg="flash"></div>
      <div data-sg="veil"></div>
      <canvas data-sg="particles"></canvas>
      <div data-sg="vignette"></div>
      <div data-sg="burst"></div>
    </div>


    <div data-sg="progress" aria-hidden="true"><i></i></div>

    <header data-sg="hero">
      <div class="kicker">THE QUEST FOR THE GOLDEN RÉSUMÉ</div>
      <h1>SAMURAI GREG</h1>
      <div class="sub">Every legend begins with a single step.</div>
    </header>


    ${CHAPTERS.map(chapterPanel).join('')}

    <nav data-sg="rail" aria-label="Story chapters"></nav>
    <nav data-sg="chapter-nav" aria-label="Chapter navigation">
      <button data-sg="previous" type="button" aria-label="Previous chapter" aria-disabled="true">
        <span aria-hidden="true">‹</span><span class="chapter-nav-label" aria-hidden="true">Previous</span>
      </button>
      <p data-sg="chapter-label" aria-live="polite" aria-atomic="true"></p>
      <button data-sg="next" type="button" aria-label="Next chapter">
        <span class="chapter-nav-label" aria-hidden="true">Next</span><span aria-hidden="true">›</span>
      </button>
      <p data-sg="chapter-guide">Scroll or swipe, use the arrows, or select a chapter.</p>
    </nav>
    <div data-sg="scrollbar" aria-hidden="true"><i></i></div>
    ${import.meta.env.DEV ? '<div data-sg="debug"></div>' : ''}
  </div>
</div>`;
