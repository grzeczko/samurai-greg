import { audioPreference } from '../experience/audioPreference.js';
import { prepareCinematicMedia } from '../parallax/audio/mediaActivation.js';
import { analytics } from '../services/analyticsService.js';
import { Component, lazy, Suspense, useCallback, useRef, useReducer, useEffect, useState } from 'react';
import { ArrowRight, BookOpen, Trophy } from 'lucide-react';
import { Link, useBlocker, useBeforeUnload, useLocation, useNavigate } from 'react-router-dom';
import { createCinematicAnalytics } from '../analytics/cinematic.js';
import { createGameAnalytics } from '../analytics/game.js';
import { getDeviceType } from '../hooks/useMobileGameDevice.js';
import GameSlot from './GameSlot.jsx';
import ShareQuestBar from './ShareQuestBar.jsx';
import PortfolioRecognition from './PortfolioRecognition.jsx';
import { focusQuestGame } from '../experience/focus.js';
import { useDesktopFullscreen } from '../experience/fullscreen.js';
import { initialExperience, experienceReducer, experienceState } from '../experience/state.js';
import { QUEST_DIAGNOSTICS_BUILD, questCheckpoint } from '../experience/questDiagnostics.js';
import { GAME_HEADER_COPY as copy, PROFESSIONAL_TITLE } from './gameHeaderCopy.js';
import { resumeLinks } from '../data/resumeData.js';
import { RESUME_FILES } from '../data/resumeFiles.js';
import { CHAPTERS, GAME_INVITATION } from '../data/cinematicStory.js';
import { createMobileCinematicRecovery } from '../experience/mobileCinematicRecovery.js';
import { mobileIntroPreference, reducedMotionQuery } from '../experience/renderingProfile.js';
import { saveCinematicStop } from '../parallax/historyPosition.js';
import { SiteFooter, SiteHeader } from './SiteChrome.jsx';

const ParallaxExperience = import.meta.env.VITE_PARALLAX_INTRO === 'true' ? lazy(() => import('../parallax/ParallaxExperience.jsx')) : null;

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

function ProfessionalLinks() {
  return <div className="portfolio-links">
    <nav aria-label="Professional profiles">
      <a href={resumeLinks.linkedIn} target="_blank" rel="noreferrer">LinkedIn</a>
      <a href={resumeLinks.github} target="_blank" rel="noreferrer">GitHub</a>
      <a href={resumeLinks.stackOverflow} target="_blank" rel="noreferrer">Stack Overflow</a>
    </nav>
    <nav aria-label="Résumé downloads">
      {Object.entries(RESUME_FILES).map(([format, file]) => <a key={format} href={file.href} download={file.filename}
        onClick={() => analytics.track('resume_download', { file_format: format, source_surface: 'cinematic_opening' })}>{file.label}</a>)}
    </nav>
  </div>;
}

function OpeningCopy({ onBegin }) {
  return <>
    <p className="portfolio-experience">{copy.identity} <span aria-hidden="true">·</span> {copy.badge}</p>
    <h1 className="portfolio-title">{copy.brandTitle}</h1>
    <p className="portfolio-quest">{copy.questTitle}</p>
    <div className="portfolio-identity">
      <p className="portfolio-role">{PROFESSIONAL_TITLE}</p>
      {copy.roles.slice(1).map(role => <p className="portfolio-discipline" key={role}>{role}</p>)}
      <p className="portfolio-tagline">{copy.tagline}</p>
    </div>
    <div className="portfolio-actions">
      <button type="button" onClick={onBegin}>Begin the Journey</button>
      <Link to="/resume">View Résumé</Link>
    </div>
    <ProfessionalLinks />
  </>;
}

function StoryTranscript({ disclosure }) {
  return <details ref={disclosure} id="story-transcript" className="portfolio-transcript">
    <summary><BookOpen size={17} aria-hidden="true" /> Read the Full Story</summary>
    <div className="portfolio-transcript-folio">
      {CHAPTERS.map(({ numeral, title, place, quote, paragraphs, motto, closing }) => <section key={numeral}>
        <h2>Chapter {numeral} · {title}</h2>
        <p>{place}</p>
        <blockquote>“{quote}”</blockquote>
        {paragraphs.map(paragraph => <p key={paragraph}>{paragraph}</p>)}
        {motto && <p>{motto}</p>}
        {closing && <p>{closing}</p>}
      </section>)}
    </div>
  </details>;
}

export default function CinematicHome({ lightweight = false, tablet = false }) {
  const engine = useRef(null);
  const prepareAudioRef = useRef(null);
  const preparedMediaRef = useRef(null);
  const [journeyAnalytics] = useState(createCinematicAnalytics);
  const [gameAnalytics] = useState(createGameAnalytics);
  const opening = useRef(null);
  const stage = useRef(null);
  const transcript = useRef(null);
  const chapterProgress = useRef(null);
  const pendingJourney = useRef(null);
  const focusAnimation = useRef(false);
  const { state: routeState, hash } = useLocation();
  const navigate = useNavigate();
  const { enter: enterFullscreen, exit: exitFullscreen } = useDesktopFullscreen();
  const [recovery] = useState(() => lightweight ? createMobileCinematicRecovery(window) : null);
  const [mobileProfile, setMobileProfile] = useState(() => recovery?.profile ?? 'balanced');
  const [recoveryNotice, setRecoveryNotice] = useState(() => (recovery?.interruptions ?? 0) > 0);
  const [staticIntro, setStaticIntro] = useState(() => {
    if (!lightweight) return false;
    try { return localStorage.getItem(mobileIntroPreference) === 'static'; } catch { return false; }
  });
  const [reducedMotion, setReducedMotion] = useState(() => lightweight && matchMedia(reducedMotionQuery).matches);
  const [introFailed, setIntroFailed] = useState(false);
  const mobileAnimated = lightweight && ParallaxExperience !== null &&
    !staticIntro && !reducedMotion && mobileProfile !== 'static';
  useEffect(() => recovery?.connect(), [recovery]);
  useEffect(() => {
    if (!lightweight) return;
    const media = matchMedia(reducedMotionQuery);
    const change = event => setReducedMotion(event.matches);
    media.addEventListener('change', change);
    return () => media.removeEventListener('change', change);
  }, [lightweight]);
  const setMobileStatic = useCallback(value => {
    setStaticIntro(value);
    try { localStorage.setItem(mobileIntroPreference, value ? 'static' : 'animated'); } catch { /* Keep the current session usable. */ }
  }, []);
  const chooseAnimation = profile => {
    saveCinematicStop(0);
    recovery?.choose(profile);
    focusAnimation.current = true;
    setMobileProfile(profile);
    setRecoveryNotice(false);
    setIntroFailed(false);
    setMobileStatic(false);
  };
  const mobileIntroFailure = useCallback(() => {
    recovery?.exit();
    setIntroFailed(true);
    setMobileStatic(true);
    document.getElementById('cinematic-intro')?.scrollIntoView({ block: 'start', behavior: 'instant' });
  }, [recovery, setMobileStatic]);
  const [state, dispatch] = useReducer(experienceReducer, initialExperience);
  const owner = useRef(state.owner);
  const entryFocus = useRef(null);
  const questInProgress = ['playing', 'portal'].includes(state.phase);
  const blocker = useBlocker(({ currentLocation, nextLocation }) => questInProgress && currentLocation.pathname !== nextLocation.pathname);
  useBeforeUnload(useCallback(event => {
    if (questInProgress) { event.preventDefault(); event.returnValue = ''; }
  }, [questInProgress]));
  useEffect(() => () => { owner.current = 'route-departure'; engine.current?.pause(); if (entryFocus.current !== null) cancelAnimationFrame(entryFocus.current); }, []);
  const gameOwnsPage = state.owner === 'game' && state.foreground && blocker.state !== 'blocked';
  const gameActive = gameOwnsPage && state.gameVisible;
  useEffect(() => { owner.current = state.owner; }, [state.owner]);
  const attach = useCallback(value => {
    engine.current = value;
    if (value && owner.current !== 'cinematic') value.pause();
    if (value && focusAnimation.current) {
      focusAnimation.current = false;
      stage.current?.scrollIntoView({ block: 'start', behavior: 'instant' });
      stage.current?.focus({ preventScroll: true });
    }
    if (value && pendingJourney.current) {
      const { permission } = pendingJourney.current;
      pendingJourney.current = null;
      value.goTo(1, permission !== null && permission === analytics.token() ? 'begin_journey' : undefined);
      stage.current?.querySelector('.sg-parallax')?.focus({ preventScroll: true });
    }
  }, []);
  useEffect(() => {
    if (state.owner === 'cinematic' && state.foreground) engine.current?.resume();
    else engine.current?.pause();
  }, [state.owner, state.foreground]);
  useEffect(() => {
    const visibility = () => dispatch({ type: 'FOREGROUND', visible: !document.hidden });
    visibility(); document.addEventListener('visibilitychange', visibility);
    const observer = lightweight && !mobileAnimated ? null : new IntersectionObserver(([entry]) => {
      // The fullscreen layout hides the desktop cinematic without removing its geometry.
      if (!lightweight && getComputedStyle(entry.target).visibility === 'hidden') return;
      if (entry.intersectionRatio >= .6) dispatch({ type: 'VIEW_INTRO' });
    }, { threshold: [.6] });
    observer?.observe(stage.current);
    return () => { document.removeEventListener('visibilitychange', visibility); observer?.disconnect(); };
  }, [lightweight, mobileAnimated]);
  const enterGame = useCallback((source = 'navigation') => {
    gameAnalytics.enter(source, getDeviceType());
    if (QUEST_DIAGNOSTICS_BUILD) questCheckpoint('cinematic-to-game');
    recovery?.exit();
    engine.current?.pause();
    preparedMediaRef.current = null;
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
  }, [gameAnalytics, recovery]);
  const playGame = (source = 'navigation') => {
    enterFullscreen();
    enterGame(source);
  };
  const enterFromCinematic = (event, source) => {
    if (event && !lightweight) playGame(source);
    else enterGame(source);
  };
  useEffect(() => {
    if (routeState?.enterQuest) enterGame();
    else if (hash === '#quest-section' || hash === '#story-transcript') {
      const target = document.getElementById(hash.slice(1));
      if (target instanceof HTMLDetailsElement) target.open = true;
      target?.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
  }, [routeState, hash, enterGame]);
  const openingId = mobileAnimated ? 'mobile-cinematic' : 'cinematic-intro';
  const prepareStoryAudio = useCallback(() => {
    if (prepareAudioRef.current) {
      prepareAudioRef.current();
    } else if (mobileAnimated && audioPreference.get() === true && !preparedMediaRef.current?.length) {
      try { preparedMediaRef.current = prepareCinematicMedia(); } catch { /* The story can still open. */ }
    }
  }, [mobileAnimated]);
  const replay = useCallback(() => {
    prepareStoryAudio();
    if (QUEST_DIAGNOSTICS_BUILD) questCheckpoint('return-to-cinematic');
    // Keep the existing Phaser session mounted while returning to the opening.
    pendingJourney.current = null;
    saveCinematicStop(0);
    gameAnalytics.returnToStory();
    journeyAnalytics.reset();
    exitFullscreen();
    recovery?.replay();
    dispatch({ type: 'REPLAY' });
    engine.current?.replay();
    document.getElementById(openingId)?.scrollIntoView({ block: 'start', behavior: 'instant' });
    const target = lightweight ? stage.current : stage.current?.querySelector('.sg-parallax') ?? stage.current;
    target?.focus({ preventScroll: true });
  }, [exitFullscreen, gameAnalytics, journeyAnalytics, lightweight, openingId, prepareStoryAudio, recovery]);
  const showPortfolio = useCallback(() => {
    recovery?.exit();
    const profile = document.getElementById('cinematic-intro');
    profile?.scrollIntoView({ block: 'start', behavior: 'instant' });
    profile?.focus({ preventScroll: true });
  }, [recovery]);
  const readFullStory = useCallback(() => {
    recovery?.exit();
    const story = transcript.current;
    story.open = true;
    story.scrollIntoView({ block: 'start', behavior: 'instant' });
    story.querySelector('summary').focus({ preventScroll: true });
  }, [recovery]);
  const beginJourney = () => {
    if (lightweight && !mobileAnimated) {
      readFullStory();
      return;
    }
    dispatch({ type: 'VIEW_INTRO' });
    const element = stage.current?.querySelector('.sg-parallax');
    (element ?? stage.current)?.scrollIntoView({ block: 'start', behavior: 'instant' });
    if (engine.current) {
      engine.current.goTo(1, 'begin_journey');
      element?.focus({ preventScroll: true });
    } else pendingJourney.current = { permission: analytics.token() };
  };
  const viewResume = useCallback(event => {
    if (event.button !== 0 || event.metaKey || event.altKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    navigate('/resume');
  }, [navigate]);
  const progress = useCallback(progress => {
    const pastOpening = progress >= .28;
    if (opening.current && opening.current.classList.contains('portfolio-opening--past') !== pastOpening) {
      opening.current.classList.toggle('portfolio-opening--past', pastOpening);
    }
  }, []);
  const ProfileHeading = state.owner === 'cinematic' ? 'h2' : 'h1';
  const ready = useCallback(() => dispatch({ type: 'GAME_READY' }), []);
  const phase = useCallback((phase, paused) => dispatch({ type: 'GAME_PHASE', phase, paused }), []);
  const visible = useCallback(visible => dispatch({ type: 'GAME_VISIBILITY', visible }), []);
  const failure = useCallback(() => dispatch({ type: 'FAILURE' }), []);
  const retry = useCallback(() => dispatch({ type: 'RETRY' }), []);
  const finale = useCallback(() => {
    journeyAnalytics.complete();
    recovery?.finish();
    dispatch({ type: 'FINALE' });
  }, [journeyAnalytics, recovery]);
  return <div className={lightweight ? 'cinematic-home mobile-portfolio' : 'cinematic-home'} data-experience={experienceState(state)}>
    <SiteHeader onReplay={replay} replayHref={`#${openingId}`} onPlay={playGame} preserveQuest={questInProgress || state.phase === 'complete'}
      progressRef={!lightweight || mobileAnimated ? chapterProgress : undefined} />
    <main>
      {lightweight ? (
        <>
          {mobileAnimated && <section id="mobile-cinematic" ref={stage} tabIndex={-1} className={tablet ? 'mobile-cinematic mobile-cinematic--tablet' : 'mobile-cinematic'} aria-label="Animated intro">
            <div ref={opening} className="portfolio-opening" inert={state.owner !== 'cinematic'}><OpeningCopy onBegin={beginJourney} /></div>
            <div className="mobile-cinematic-stage">
              {state.owner === 'cinematic' && <>
                <MobileIntroBoundary onFailure={mobileIntroFailure}>
                  <Suspense fallback={<div className="intro-loading" role="status">Preparing the story…</div>}>
                    <ParallaxExperience key={mobileProfile} integrated prepareAudioRef={prepareAudioRef} preparedMediaRef={preparedMediaRef} mobileDom tablet={tablet} journeyAnalytics={journeyAnalytics} mobileProfile={mobileProfile} progressRef={chapterProgress}
                      onStageActive={recovery?.setStageActive} onSettled={recovery?.settle} onReplay={recovery?.replay}
                      onEngine={attach} onProgress={progress} onComplete={finale}
                      onEnterGame={enterFromCinematic} onViewResume={viewResume} onReadFullStory={readFullStory} onExit={showPortfolio}
                      onAssetError={mobileIntroFailure} onRendererError={mobileIntroFailure} />
                  </Suspense>
                </MobileIntroBoundary>
                <a className="mobile-cinematic-portfolio" href="#cinematic-intro">Explore More</a>
              </>}
            </div>
          </section>}
          <section id="cinematic-intro" ref={mobileAnimated ? null : stage} tabIndex={-1}
            className={mobileAnimated ? 'mobile-opening mobile-opening--animated' : 'mobile-opening'} aria-label="Samurai Greg portfolio">
            {!mobileAnimated && <img src="/mobile-samurai-opening.webp" width="960" height="600" alt="" fetchPriority="high" />}
            <div className="mobile-opening-copy">
              {mobileAnimated ? <>
                <ProfileHeading className="portfolio-role">{copy.identity} · {PROFESSIONAL_TITLE}</ProfileHeading>
                <ProfessionalLinks />
              </> : <OpeningCopy onBegin={beginJourney} />}
              {ParallaxExperience && !reducedMotion && <div className="mobile-intro-controls">
                {mobileAnimated ? <>
                  <button onClick={() => { recovery?.exit(); setRecoveryNotice(false); setMobileStatic(true); }}>Use static view</button>
                  <button onClick={() => chooseAnimation(mobileProfile === 'low' ? 'balanced' : 'low')}>
                    {mobileProfile === 'low' ? 'Use balanced animation' : 'Use low-memory animation'}
                  </button>
                  <button onClick={replay}>Replay Intro</button>
                </> : <button onClick={() => chooseAnimation(introFailed || mobileProfile === 'static' ? 'low' : mobileProfile)}>
                  {introFailed || mobileProfile === 'static' ? 'Retry animated intro' : 'Play animated intro'}
                </button>}
              </div>}
              {recoveryNotice && !introFailed && (mobileAnimated || mobileProfile === 'static') && <p role="status">
                {mobileProfile === 'static'
                  ? 'The cinematic may have been interrupted more than once. The static story is available.'
                  : 'The previous cinematic session may have been interrupted. Low-memory animation is selected.'}
              </p>}
              {introFailed && <p role="status">The animated intro could not load. The static portfolio is available.</p>}
            </div>
          </section>
        </>
      ) : (
        <section id="cinematic-intro" className="portfolio-intro" aria-label="Cinematic portfolio">
          <div ref={opening} className="portfolio-opening"><OpeningCopy onBegin={beginJourney} /></div>
          <div ref={stage} className="portfolio-stage" tabIndex={-1}>
            <Suspense fallback={<div className="intro-loading" role="status">Preparing the story…</div>}>
              <ParallaxExperience integrated prepareAudioRef={prepareAudioRef} journeyAnalytics={journeyAnalytics} progressRef={chapterProgress} onEngine={attach} onProgress={progress} onComplete={finale} onEnterGame={enterFromCinematic} onViewResume={viewResume} onReadFullStory={readFullStory} />
            </Suspense>
          </div>
        </section>
      )}
      <div className="portfolio-epilogue">
        <GameSlot gameAnalytics={gameAnalytics} requested={state.requested} active={gameActive} ownsPage={gameOwnsPage} invitation={
          <div className="epilogue-invitation">
            <div className="epilogue-ornament" aria-hidden="true"><span /></div>
            <p className="portfolio-experience">{GAME_INVITATION.eyebrow}</p>
            <h2>{GAME_INVITATION.heading}</h2>
            <p>{GAME_INVITATION.description}</p>
            <div className="portfolio-actions">
              <button type="button" onClick={() => playGame('epilogue')}>{GAME_INVITATION.action} <ArrowRight size={17} aria-hidden="true" /></button>
            </div>
          </div>}
          onReplayIntro={replay} onPrepareStoryAudio={prepareStoryAudio} returnLabel={lightweight && !mobileAnimated ? 'Back to portfolio' : undefined}
          onReady={ready} onPhaseChange={phase} onVisibilityChange={visible} onFailure={failure} onRetry={retry} />
        <div className="epilogue-secondary">
          <StoryTranscript disclosure={transcript} />
          <Link to="/hall-of-fame" target={questInProgress ? '_blank' : undefined} rel={questInProgress ? 'noopener' : undefined}>
            <Trophy size={17} aria-hidden="true" /> Hall of Fame
          </Link>
        </div>
        <div className="epilogue-panels">
          <section className="portfolio-sharing" aria-labelledby="epilogue-share">
            <h2 id="epilogue-share">Pass the Story Onward</h2>
            <p>Know someone who would appreciate a different kind of résumé?</p>
            <ShareQuestBar />
          </section>
          <PortfolioRecognition />
        </div>
      </div>
    </main>
    <SiteFooter />
    {blocker.state === 'blocked' && <LeaveQuestDialog onStay={() => {
      blocker.reset();
      document.getElementById('quest-game')?.focus({ preventScroll: true });
    }} onLeave={() => { gameAnalytics.depart(); blocker.proceed(); }} />}
  </div>;
}
