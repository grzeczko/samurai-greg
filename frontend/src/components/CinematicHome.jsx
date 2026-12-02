import { Component, lazy, Suspense, useCallback, useRef, useReducer, useEffect, useState } from 'react';
import { useBlocker, useBeforeUnload } from 'react-router-dom';
import GameSlot from './GameSlot.jsx';
import ShareQuestBar from './ShareQuestBar.jsx';
import PortfolioRecognition from './PortfolioRecognition.jsx';
import { focusQuestGame } from '../experience/focus.js';
import { initialExperience, experienceReducer, experienceState } from '../experience/state.js';
import { GAME_HEADER_COPY as copy } from './gameHeaderCopy.js';
import { resumeLinks } from '../data/resumeData.js';
import { RESUME_FILES } from '../data/resumeFiles.js';
import { SiteFooter, SiteHeader } from './SiteChrome.jsx';

const ParallaxExperience = import.meta.env.VITE_PARALLAX_INTRO === 'true' ? lazy(() => import('../parallax/ParallaxExperience.jsx')) : null;
const mobilePreference = 'samurai-greg-mobile-intro';
const reducedMotionQuery = '(prefers-reduced-motion: reduce)';

class MobileIntroBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onFailure(); }
  render() { return this.state.failed ? null : this.props.children; }
}

function LeaveQuestDialog({ onStay, onLeave }) {
  const dialog = useRef(null);
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  const stay = () => {
    dialog.current.close();
    onStay();
  };

  return <dialog ref={dialog} className="quest-leave" role="alertdialog" aria-labelledby="leave-quest-heading"
    aria-describedby="leave-quest-description" onCancel={event => { event.preventDefault(); stay(); }}>
    <div>
      <h2 id="leave-quest-heading">Leave this quest?</h2>
      <p id="leave-quest-description">Leaving this page ends the current quest. Replay within this page keeps your progress.</p>
      <button autoFocus onClick={stay}>Keep playing</button>
      <button onClick={onLeave}>Leave quest</button>
    </div>
  </dialog>;
}

function OpeningCopy({ heading: Heading = 'h1' }) {
  return <>
    <p className="portfolio-name">{copy.identity}</p>
    <p className="portfolio-experience">{copy.badge}</p>
    <Heading>{copy.brandTitle}</Heading>
    <p className="portfolio-quest">{copy.questTitle}</p>
    <div className="portfolio-identity">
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
  </>;
}

export default function CinematicHome({ lightweight = false, tablet = false }) {
  const engine = useRef(null);
  const opening = useRef(null);
  const stage = useRef(null);
  const [staticIntro, setStaticIntro] = useState(() => {
    if (!lightweight) return false;
    try { return localStorage.getItem(mobilePreference) === 'static'; } catch { return false; }
  });
  const [reducedMotion, setReducedMotion] = useState(() => lightweight && matchMedia(reducedMotionQuery).matches);
  const [introFailed, setIntroFailed] = useState(false);
  const mobileAnimated = lightweight && ParallaxExperience !== null && !staticIntro && !reducedMotion;
  useEffect(() => {
    if (!lightweight) return;
    const media = matchMedia(reducedMotionQuery);
    const change = event => setReducedMotion(event.matches);
    media.addEventListener('change', change);
    return () => media.removeEventListener('change', change);
  }, [lightweight]);
  const setMobileStatic = useCallback(value => {
    setStaticIntro(value);
    try { localStorage.setItem(mobilePreference, value ? 'static' : 'animated'); } catch { /* Keep the current session usable. */ }
  }, []);
  const mobileIntroFailure = useCallback(() => {
    setIntroFailed(true);
    setMobileStatic(true);
    document.getElementById('cinematic-intro')?.scrollIntoView({ block: 'start', behavior: 'instant' });
  }, [setMobileStatic]);
  const [state, dispatch] = useReducer(experienceReducer, initialExperience);
  const owner = useRef(state.owner);
  const entryFocus = useRef(null);
  const questInProgress = ['playing', 'portal'].includes(state.phase);
  const blocker = useBlocker(({ currentLocation, nextLocation }) => questInProgress && currentLocation.pathname !== nextLocation.pathname);
  useBeforeUnload(useCallback(event => {
    if (questInProgress) { event.preventDefault(); event.returnValue = ''; }
  }, [questInProgress]));
  useEffect(() => () => { owner.current = 'route-departure'; engine.current?.pause(); if (entryFocus.current !== null) cancelAnimationFrame(entryFocus.current); }, []);
  const gameActive = state.owner === 'game' && state.foreground && state.gameVisible && blocker.state !== 'blocked';
  useEffect(() => { owner.current = state.owner; }, [state.owner]);
  const attach = useCallback(value => {
    engine.current = value;
    if (value && owner.current !== 'cinematic') value.pause();
  }, []);
  useEffect(() => {
    if (state.owner === 'cinematic' && state.foreground) engine.current?.resume();
    else engine.current?.pause();
  }, [state.owner, state.foreground]);
  useEffect(() => {
    const visibility = () => dispatch({ type: 'FOREGROUND', visible: !document.hidden });
    visibility(); document.addEventListener('visibilitychange', visibility);
    const observer = lightweight && !mobileAnimated ? null : new IntersectionObserver(entries => {
      if (entries[0].intersectionRatio >= .6) dispatch({ type: 'VIEW_INTRO' });
    }, { threshold: [.6] });
    observer?.observe(stage.current);
    return () => { document.removeEventListener('visibilitychange', visibility); observer?.disconnect(); };
  }, [lightweight, mobileAnimated]);
  const enterGame = useCallback(() => {
    engine.current?.pause();
    dispatch({ type: 'ENTER_GAME' });
    const game = document.getElementById('quest-section');
    game?.scrollIntoView({ block: 'start', behavior: 'instant' });
    game?.focus({ preventScroll: true });
    if (entryFocus.current !== null) cancelAnimationFrame(entryFocus.current);
    entryFocus.current = requestAnimationFrame(() => {
      entryFocus.current = requestAnimationFrame(() => {
        entryFocus.current = null;
        if (owner.current === 'game') focusQuestGame();
      });
    });
  }, []);
  const replay = useCallback(() => {
    // Keep the existing Phaser session mounted while returning to the opening.
    dispatch({ type: 'REPLAY' });
    engine.current?.replay();
    const openingId = mobileAnimated ? 'mobile-cinematic' : 'cinematic-intro';
    document.getElementById(openingId)?.scrollIntoView({ block: 'start', behavior: 'instant' });
    const target = lightweight ? stage.current : stage.current?.querySelector('.sg-parallax');
    target?.focus({ preventScroll: true });
  }, [lightweight, mobileAnimated]);
  const showPortfolio = useCallback(() => {
    const profile = document.getElementById('cinematic-intro');
    profile?.scrollIntoView({ block: 'start', behavior: 'instant' });
    profile?.focus({ preventScroll: true });
  }, []);
  const progress = useCallback(progress => {
    const pastOpening = progress >= .28;
    if (opening.current && opening.current.classList.contains('portfolio-opening--past') !== pastOpening) {
      opening.current.classList.toggle('portfolio-opening--past', pastOpening);
    }
  }, []);
  const ready = useCallback(() => dispatch({ type: 'GAME_READY' }), []);
  const phase = useCallback((phase, paused) => dispatch({ type: 'GAME_PHASE', phase, paused }), []);
  const visible = useCallback(visible => dispatch({ type: 'GAME_VISIBILITY', visible }), []);
  const failure = useCallback(() => dispatch({ type: 'FAILURE' }), []);
  const retry = useCallback(() => dispatch({ type: 'RETRY' }), []);
  const finale = useCallback(() => dispatch({ type: 'FINALE' }), []);
  return <div className={lightweight ? 'cinematic-home mobile-portfolio' : 'cinematic-home'} data-experience={experienceState(state)}>
    <SiteHeader onReplay={lightweight ? undefined : replay}
      playAction={<button onClick={enterGame}>{state.ready ? 'Return to Game' : lightweight && !mobileAnimated ? 'Play Game' : 'Skip Intro / Play Game'}</button>} />
    <main>
      {lightweight ? (
        <>
          {mobileAnimated && <section id="mobile-cinematic" ref={stage} tabIndex={-1} className={tablet ? 'mobile-cinematic mobile-cinematic--tablet' : 'mobile-cinematic'} aria-label="Animated intro">
            {state.owner === 'cinematic' && <>
              <MobileIntroBoundary onFailure={mobileIntroFailure}>
                <Suspense fallback={<div className="intro-loading" role="status">Preparing the story…</div>}>
                  <ParallaxExperience integrated mobileDom onEngine={attach} onComplete={finale} onEnterGame={enterGame}
                    onExit={showPortfolio} onAssetError={mobileIntroFailure} onRendererError={mobileIntroFailure} />
                </Suspense>
              </MobileIntroBoundary>
              <a className="mobile-cinematic-portfolio" href="#cinematic-intro">Portfolio</a>
            </>}
          </section>}
          <section id="cinematic-intro" ref={mobileAnimated ? null : stage} tabIndex={-1}
            className={mobileAnimated ? 'mobile-opening mobile-opening--animated' : 'mobile-opening'} aria-label="Samurai Greg portfolio">
            {!mobileAnimated && <img src="/mobile-samurai-opening.webp" width="960" height="600" alt="" fetchPriority="high" />}
            <div className="mobile-opening-copy">
              <OpeningCopy heading={mobileAnimated && state.owner === 'cinematic' ? 'h2' : 'h1'} />
              {ParallaxExperience && !reducedMotion && <div className="mobile-intro-controls">
                <button onClick={() => { setIntroFailed(false); setMobileStatic(mobileAnimated); }}>
                  {mobileAnimated ? 'Use static view' : 'Play animated intro'}
                </button>
                {mobileAnimated && <button onClick={replay}>Replay Intro</button>}
              </div>}
              {introFailed && <p role="status">The animated intro could not load. The static portfolio is available.</p>}
            </div>
          </section>
        </>
      ) : (
        <section id="cinematic-intro" className="portfolio-intro" aria-label="Cinematic portfolio">
          <div ref={opening} className="portfolio-opening"><OpeningCopy /></div>
          <div ref={stage} className="portfolio-stage">
            <Suspense fallback={<div className="intro-loading" role="status">Preparing the story…</div>}>
              <ParallaxExperience integrated onEngine={attach} onProgress={progress} onComplete={finale} onEnterGame={enterGame} />
            </Suspense>
          </div>
        </section>
      )}
      <GameSlot requested={state.requested} active={gameActive} onEnterGame={enterGame} onReplayIntro={replay}
        returnLabel={lightweight && !mobileAnimated ? 'Back to portfolio' : undefined}
        onReady={ready} onPhaseChange={phase} onVisibilityChange={visible} onFailure={failure} onRetry={retry} />
      <div className="portfolio-sharing"><ShareQuestBar /></div>
      <PortfolioRecognition />
    </main>
    <SiteFooter />
    {blocker.state === 'blocked' && <LeaveQuestDialog onStay={() => {
      blocker.reset();
      document.getElementById('quest-game')?.focus({ preventScroll: true });
    }} onLeave={() => blocker.proceed()} />}
  </div>;
}
