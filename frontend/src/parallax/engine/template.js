export const template = `<div data-sg="loader" role="status" aria-live="polite">
  <div class="loader-inner">
    <div class="loader-mark">侍</div>
    <h2>SAMURAI GREG</h2>
    <div class="bar"><i data-sg="loadbar"></i></div>
  </div>
</div>

<div data-sg="scroller">
  <div data-sg="stage">


    <section data-sg="finale" aria-hidden="true">
      <div class="finale-inner">
        <div class="kicker">THE QUEST FOR THE GOLDEN RÉSUMÉ</div>
        <h2>Enter the Game</h2>
        <div class="tag">The story ends. The quest begins.</div>
        <button data-sg="enter" type="button" tabindex="-1">BEGIN THE QUEST</button>
        <button data-sg="replay" type="button" tabindex="-1">↺ Replay the story</button>
        <small>Phaser game hand-off: Milestone 4</small>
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
    <div data-sg="scrollcue" class="cue" aria-hidden="true"><span>Scroll to begin</span></div>
    <div data-sg="idlecue" class="cue" aria-hidden="true"><span>Keep scrolling</span></div>


    <section class="chapter" data-in="0.28" data-out="0.98">
      <div class="numeral" aria-hidden="true">I</div>
      <div class="kicker">Chapter I</div>
      <h2 class="title">The Beginning</h2>
      <div class="rule"></div>
      <div class="place">Connecticut</div>
      <p>In the quiet lands of Connecticut, a young warrior named Samurai Greg begins his journey.</p>
      <ul class="dossier"><li>Origins</li><li>First lines of code</li></ul>
    </section>
    <section class="chapter" data-in="1.05" data-out="1.88">
      <div class="numeral" aria-hidden="true">II</div>
      <div class="kicker">Chapter II</div>
      <h2 class="title">The Journey</h2>
      <div class="rule"></div>
      <div class="place">New York City</div>
      <p>Samurai Greg travels to New York City, spending nearly two decades facing ever greater technological challenges.</p>
      <ul class="dossier"><li>Nearly two decades</li><li>New York City</li></ul>
    </section>
    <section class="chapter chapter-mastery" data-in="1.95" data-out="2.9">
      <div class="numeral" aria-hidden="true">III</div>
      <div class="kicker">Chapter III</div>
      <h2 class="title">Mastery</h2>
      <div class="rule"></div>
      <div class="place">Skills forged. Systems built.</div>
      <p>Through countless battles he masters five disciplines.</p>
      <ol class="skills">
        <li>Frontend</li><li>Backend</li><li>Cloud</li><li>AI / ML</li><li>Enterprise</li>
      </ol>
    </section>
    <section class="chapter" data-in="3.05" data-out="3.88">
      <div class="numeral" aria-hidden="true">IV</div>
      <div class="kicker">Chapter IV</div>
      <h2 class="title">Darkness Falls</h2>
      <div class="rule"></div>
      <div class="place">The Demon Samurai rises</div>
      <p>Darkness spreads across the digital realm. The Demon Samurai emerges and seals away the legendary Golden Résumé.</p>
    </section>
    <section class="chapter" data-in="4.2" data-out="4.92">
      <div class="numeral" aria-hidden="true">V</div>
      <div class="kicker">Chapter V</div>
      <h2 class="title">The Crossroads</h2>
      <div class="rule"></div>
      <div class="place">A new path lies ahead</div>
      <p>The darkness begins to lift. Samurai Greg reaches a crossroads, leaving the familiar path behind.</p>
    </section>
    <section class="chapter" data-in="5.3" data-out="6.02">
      <div class="numeral" aria-hidden="true">VI</div>
      <div class="kicker">Chapter VI</div>
      <h2 class="title">The Final Quest</h2>
      <div class="rule"></div>
      <div class="place">The Golden Résumé awaits</div>
      <p>In the distance the Golden Résumé glows, waiting to be reclaimed. The final quest begins.</p>
    </section>
    <section class="chapter chapter-final" data-in="6.06" data-out="6.33">
      <div class="numeral" aria-hidden="true">VII</div>
      <div class="kicker">Chapter VII</div>
      <h2 class="title">Enter the Game</h2>
      <div class="rule"></div>
      <div class="place">Draw your sword</div>
    </section>

    <nav data-sg="rail" aria-label="Story chapters">
      <button type="button" data-go="0"><span>The Beginning</span></button>
      <button type="button" data-go="1"><span>The Journey</span></button>
      <button type="button" data-go="2"><span>Mastery</span></button>
      <button type="button" data-go="3"><span>Darkness Falls</span></button>
      <button type="button" data-go="4"><span>The Crossroads</span></button>
      <button type="button" data-go="5"><span>The Final Quest</span></button>
      <button type="button" data-go="6"><span>Enter the Game</span></button>
    </nav>
    <div data-sg="scrollbar" aria-hidden="true"><i></i></div>
    ${import.meta.env.DEV ? '<div data-sg="debug"></div>' : ''}
  </div>
</div>`;
