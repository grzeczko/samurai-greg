import { lazy, Suspense, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import GameContainer from './GameContainer.jsx';
import { GAME_HEADER_COPY as copy } from './gameHeaderCopy.js';
import { resumeLinks } from '../data/resumeData.js';
import { RESUME_FILES } from '../data/resumeFiles.js';
import './cinematic-home.css';

const ParallaxExperience = import.meta.env.VITE_PARALLAX_INTRO === 'true' ? lazy(() => import('../parallax/ParallaxExperience.jsx')) : null;

export default function CinematicHome() {
  const engine = useRef(null);
  const opening = useRef(null);
  const attach = useCallback(value => { engine.current = value; }, []);
  const enterGame = useCallback(() => {
    engine.current?.pause();
    const game = document.getElementById('quest-game');
    game?.scrollIntoView({ block: 'start', behavior: 'instant' });
    game?.focus({ preventScroll: true });
  }, []);
  const replay = () => {
    engine.current?.setProgress(0);
    engine.current?.resume();
    document.getElementById('cinematic-intro')?.scrollIntoView({ block: 'start', behavior: 'instant' });
    document.querySelector('.sg-parallax')?.focus({ preventScroll: true });
  };
  const progress = useCallback(progress => {
    // Keep ambient frame updates outside React; hidden actions must leave tab order.
    if (opening.current) opening.current.hidden = progress >= .28;
  }, []);
  return <div className="cinematic-home">
    <header className="portfolio-nav">
      <a href="#cinematic-intro" className="portfolio-mark" onClick={event => { event.preventDefault(); replay(); }}>SG <span>Samurai Greg</span></a>
      <nav aria-label="Primary">
        <Link to="/resume">View Resume</Link>
        <Link to="/contact">Contact Me</Link>
        <button onClick={enterGame}>Skip Intro / Play Game</button>
      </nav>
    </header>
    <section id="cinematic-intro" className="portfolio-intro" aria-label="Cinematic portfolio">
      <Suspense fallback={<div className="intro-loading" role="status">Preparing the story…</div>}>
        <ParallaxExperience integrated onEngine={attach} onProgress={progress} onEnterGame={enterGame} />
      </Suspense>
      <div ref={opening} className="portfolio-opening">
        <p className="portfolio-experience">{copy.badge}</p>
        <h1>{copy.brandTitle}</h1>
        <p className="portfolio-quest">{copy.questTitle}</p>
        <div className="portfolio-identity">
          <p className="portfolio-name">{copy.identity}</p>
          {copy.roles.map(role => <p key={role}>{role}</p>)}
          <nav aria-label="Professional profiles">
            <a href={resumeLinks.linkedIn} target="_blank" rel="noreferrer">LinkedIn</a>
            <a href={resumeLinks.stackOverflow} target="_blank" rel="noreferrer">Stack Overflow</a>
            <a href={resumeLinks.github} target="_blank" rel="noreferrer">GitHub</a>
          </nav>
          <nav aria-label="Résumé downloads">
            {Object.values(RESUME_FILES).map(file => <a key={file.filename} href={file.href} download={file.filename}>{file.label}</a>)}
          </nav>
        </div>
      </div>
    </section>
    <GameContainer integrated onReplayIntro={replay} />
  </div>;
}
