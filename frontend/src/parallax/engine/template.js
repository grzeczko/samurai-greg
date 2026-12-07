import { CHAPTERS, CINEMATIC_FINALE } from '../../data/cinematicStory.js';

const list = items => items.map(item => `<li>${item}</li>`).join('');

const ornament = '<span class="chapter-ornament" aria-hidden="true"><i></i></span>';
const bookIcon = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
  stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d="M12 6c-2.6-2-5.6-2.5-9-1.5v14c3.4-1 6.4-.5 9 1.5 2.6-2 5.6-2.5 9-1.5v-14c-3.4-1-6.4-.5-9 1.5Zm0 0v14"/>
</svg>`;
const katanaIcon = `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor"
  stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d="M8 16C13 11 17 6 22 2c-2 6-7 12-12 16M6 14l4 4m-2 0-4 4-2-2 4-4m-3 3 2 2"/>
</svg>`;

function chapterPanel({ numeral, title, place, accent, quote, teaser, layout }) {
  const { width, height, inset, lift, padding, opacity, portraitAlign = 'center' } = layout;
  return `<section class="chapter" data-chapter="${numeral}" aria-hidden="true" inert
    data-portrait-align="${portraitAlign}"
    style="--chapter-width: ${width}px; --chapter-height: ${height}cqh; --chapter-inset: ${inset}cqw; --chapter-lift: ${lift}cqh; --chapter-padding: ${padding}px; --chapter-opacity: ${opacity}; --chapter-accent: ${accent}">
    <div data-sg-overflow role="region" aria-label="${title}">
      <header class="chapter-heading">
        <span class="chapter-emblem" aria-hidden="true">${numeral}</span>
        <p class="chapter-number">Chapter ${numeral}</p>
        <h2 class="chapter-title">${title}</h2>
        <p class="chapter-place">${place}</p>
      </header>
      ${ornament}
      <blockquote class="chapter-quote">“${quote}”</blockquote>
      <p class="chapter-teaser">${teaser}</p>
    </div>
    <div class="chapter-actions">
      <button data-sg="read-story" type="button" aria-haspopup="dialog">${bookIcon}Read the Chapter <span aria-hidden="true">→</span></button>
    </div>
  </section>`;
}

function chapterArticle({ numeral, title, place, quote, paragraphs, dramatic, themes, skills, motto, closing }) {
  const ending = closing ?? motto ?? paragraphs.at(-1);
  const body = closing || motto ? paragraphs : paragraphs.slice(0, -1);
  return `<article class="story-article" data-story-chapter="${numeral}" hidden>
    <header class="story-heading">
      <p class="story-imprint">The Chronicles of Samurai Greg</p>
      <span class="story-watermark" aria-hidden="true">${numeral}</span>
      <p class="chapter-number">Chapter ${numeral}</p>
      <h2 class="chapter-title" tabindex="-1">${title}</h2>
      <p class="chapter-place">${place}</p>
    </header>
    <blockquote class="chapter-quote">“${quote}”</blockquote>
    ${ornament}
    <div class="story-prose">
      ${body.map((paragraph, i) => `<p${i === dramatic ? ' class="story-dramatic"' : ''}>${paragraph}</p>`).join('')}
    </div>
    <div class="story-ending">
      ${ornament}
      <p>${ending}</p>
    </div>
    ${skills ? `<h3 class="story-skills-heading">The Five Arts of Mastery</h3>
    <ol class="skills" aria-label="Engineering disciplines">${list(skills)}</ol>` : ''}
    <ul class="dossier" aria-label="Themes">${list(themes)}</ul>
  </article>`;
}

export const template = `<div data-sg="loader" role="status" aria-live="polite">
  <div class="loader-inner">
    <div class="loader-mark">侍</div>
    <h2>SAMURAI GREG</h2>
    <div class="bar"><i data-sg="loadbar"></i></div>
  </div>
</div>
<dialog class="story-dialog" data-sg="story-dialog">
  <button data-sg="close-story" type="button" aria-label="Close chapter" autofocus>
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>
  </button>
  <div class="story-scroll" data-sg="story-scroll" data-sg-overflow role="region" tabindex="0">
    ${CHAPTERS.map(chapterArticle).join('')}
    <nav class="story-navigation" aria-label="Chronicle chapters">
      <button data-sg="story-previous" type="button">
        <span class="story-nav-direction"><span aria-hidden="true">←</span> Previous</span><span class="story-nav-title"></span>
      </button>
      <div class="story-nav-progress">
        <p data-sg="story-progress"></p>
        <span class="story-progress-meter" aria-hidden="true">${CHAPTERS.map(() => '<i></i>').join('')}</span>
      </div>
      <button data-sg="story-next" type="button">
        <span class="story-nav-direction">Next <span aria-hidden="true">→</span></span><span class="story-nav-title"></span>
      </button>
    </nav>
  </div>
</dialog>

<div data-sg="scroller">
  <div data-sg="stage">


    <section data-sg="finale" aria-hidden="true" inert>
      <div class="finale-inner">
        <div class="kicker">${CINEMATIC_FINALE.eyebrow}</div>
        <h2>${CINEMATIC_FINALE.heading}</h2>
        <p class="tag">${CINEMATIC_FINALE.description}</p>
        <div class="finale-actions">
          <button data-sg="enter" type="button">${CINEMATIC_FINALE.action}</button>
        </div>
        <div class="finale-secondary">
          <button data-sg="full-story" type="button">Read the Full Story</button>
          <a data-sg="hall" href="/hall-of-fame">Hall of Fame</a>
          <a data-sg="resume" href="/resume">View Résumé</a>
          <button data-sg="replay" type="button">↺ Replay the story</button>
        </div>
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
      <div class="kicker">The Quest for the Golden Résumé</div>
      <h1>SAMURAI GREG</h1>
      <div class="sub">Every legend begins with a single step.</div>
    </header>


    ${CHAPTERS.map(chapterPanel).join('')}

    <div class="sword-cta" data-sg="sword-cta" inert>
      <p class="sword-cta-eyebrow">The final challenge</p>
      <button data-sg="draw-sword" type="button" disabled>${katanaIcon}<span>Draw Your Sword</span></button>
      <p class="sword-cta-caption">Your destiny awaits.</p>
    </div>

    <button data-sg="cancel-sword" type="button" hidden>Cancel draw</button>
    <nav data-sg="rail" aria-label="Story chapters"></nav>
    <nav data-sg="chapter-nav" aria-label="Chapter navigation">
      <button data-sg="previous" type="button" aria-label="Previous chapter" aria-disabled="true">
        <span aria-hidden="true">‹</span><span class="chapter-nav-label" aria-hidden="true">Previous</span>
      </button>
      <p data-sg="chapter-label" aria-live="polite" aria-atomic="true">Prologue</p>
      <button data-sg="next" type="button" aria-label="Next chapter">
        <span class="chapter-nav-label" aria-hidden="true">Next</span><span aria-hidden="true">›</span>
      </button>
      <p data-sg="chapter-guide">Scroll or swipe, use the arrows, or select a chapter.</p>
    </nav>
    <div data-sg="scrollbar" aria-hidden="true"><i></i></div>
    ${import.meta.env.DEV ? '<div data-sg="debug"></div>' : ''}
  </div>
</div>`;
