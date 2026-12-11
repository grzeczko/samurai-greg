import { useEffect, useState, useCallback } from 'react';
import { useDesktopFullscreen } from '../experience/fullscreen.js';
import { DesktopFullscreenControls } from './DesktopFullscreen.jsx';

export default function GameSlot({ gameAnalytics, requested, active, ownsPage, invitation, onReplayIntro, onPrepareStoryAudio, returnLabel, onReady, onPhaseChange, onVisibilityChange, onFailure, onRetry }) {
  const [Game, setGame] = useState(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const loadingFullscreen = useDesktopFullscreen()?.expanded && (error || (requested && !Game));
  useEffect(() => {
    if (!requested) return;
    let cancelled = false;
    import('./GameContainer.jsx').then(module => {
      if (!cancelled) setGame(() => module.default);
    }).catch(() => {
      if (!cancelled) { setError(true); onFailure(); }
    });
    return () => { cancelled = true; };
  }, [requested, attempt, onFailure]);
  const fail = useCallback(() => { setError(true); onFailure(); }, [onFailure]);
  const retry = () => { setError(false); setAttempt(value => value + 1); onRetry(); };
  return <section id="quest-section" tabIndex={-1} className="quest-slot" aria-label="Samurai Greg game entry"
    data-game-fullscreen={loadingFullscreen || undefined}>
    {loadingFullscreen && <div className="quest-desktop-loading-controls"><DesktopFullscreenControls /></div>}
    {error ? <div className="quest-loading" role="alert">
      <h2>The quest could not load</h2>
      <p>Your résumé and contact links are still available. You can also retry the game.</p>
      <button onClick={retry}>Retry game</button>
      <button onClick={onReplayIntro}>{returnLabel ?? 'Return to the story'}</button>
      <button onClick={() => window.location.reload()}>Reload page</button>
    </div> : requested && Game ? <Game key={attempt} gameAnalytics={gameAnalytics} integrated active={active} ownsPage={ownsPage}
      onReplayIntro={onReplayIntro} onPrepareStoryAudio={onPrepareStoryAudio} returnLabel={returnLabel} onReady={onReady} onPhaseChange={onPhaseChange}
      onVisibilityChange={onVisibilityChange} onFailure={fail} /> : requested ? <div className="quest-loading" role="status">
      <p className="portfolio-experience">THE QUEST FOR THE GOLDEN RÉSUMÉ</p>
      <h2>Preparing the quest…</h2>
      <p>Loading the game…</p>
      <button onClick={onReplayIntro}>{returnLabel ?? 'Return to the story'}</button>
    </div> : invitation}
  </section>;
}
