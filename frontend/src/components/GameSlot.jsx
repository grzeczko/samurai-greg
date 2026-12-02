import { useEffect, useState, useCallback } from 'react';

export default function GameSlot({ requested, active, onEnterGame, onReplayIntro, returnLabel, onReady, onPhaseChange, onVisibilityChange, onFailure, onRetry }) {
  const [Game, setGame] = useState(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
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
  return <section id="quest-section" tabIndex={-1} className="quest-slot" aria-label="Samurai Greg game entry">
    {error ? <div className="quest-loading" role="alert">
      <h2>The quest could not load</h2>
      <p>Your résumé and contact links are still available. You can also retry the game.</p>
      <button onClick={retry}>Retry game</button>
      <button onClick={onReplayIntro}>{returnLabel ?? 'Return to the story'}</button>
      <button onClick={() => window.location.reload()}>Reload page</button>
    </div> : requested && Game ? <Game key={attempt} integrated active={active}
      onReplayIntro={onReplayIntro} returnLabel={returnLabel} onReady={onReady} onPhaseChange={onPhaseChange}
      onVisibilityChange={onVisibilityChange} onFailure={fail} /> : <div className="quest-loading" role={requested ? 'status' : undefined} aria-live="polite">
      <p className="portfolio-experience">THE QUEST FOR THE GOLDEN RÉSUMÉ</p>
      <h2>{requested ? 'Preparing the quest…' : 'Begin the Quest'}</h2>
      <p>{requested ? 'Loading the game…' : 'Explore the interactive résumé, recover the lost codexes and reclaim the Golden Résumé.'}</p>
      {!requested && <button onClick={onEnterGame}>Play Game</button>}
      {requested && <button onClick={onReplayIntro}>{returnLabel ?? 'Return to the story'}</button>}
    </div>}
  </section>;
}
