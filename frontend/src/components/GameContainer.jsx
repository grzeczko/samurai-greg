import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { X } from 'lucide-react';
import Phaser from 'phaser';
import { analytics } from '../services/analyticsService.js';
import { createGameAnalytics } from '../analytics/game.js';
import gameConfig, { GAMEPLAY_CAPTURE_KEYS } from '../game/config.js';
import { SFX_KEYS } from '../game/assets.js';
import { Level1 } from '../game/scenes/Level1.js';
import { LEVEL_POWERUP_IDS } from '../data/levelPowerups.js';
import { ENABLE_LEGACY_GAME_INTRO } from '../game/featureFlags.js';
import { audioManager } from '../game/audio/AudioManager.js';
import { GameEntryScene } from '../game/scenes/GameEntryScene.js';
import { TitleScene } from '../game/scenes/TitleScene.js';
import { eventBridge } from '../game/events.js';
import { resumePowerups } from '../data/resumePowerups.js';
import { getDeviceType, useMobileGameDevice } from '../hooks/useMobileGameDevice.js';
import { useControlsInputGuard } from '../hooks/useControlsInputGuard.js';
import { usePreventNativeGameplayGestures } from '../hooks/usePreventNativeGameplayGestures.js';
import GameHeader from './GameHeader.jsx';
import { SiteFooter } from './SiteChrome.jsx';
import { focusQuestGame } from '../experience/focus.js';
import { exitNativeFullscreen, fullscreenChangeEvents, fullscreenElement, fullscreenRequestFor, useDesktopFullscreen } from '../experience/fullscreen.js';
import { DesktopFullscreenControls } from './DesktopFullscreen.jsx';
import { ControlsButton, ControlsDialog, KeyboardGuide } from './DesktopControls.jsx';
import { createGameLifecycle, destroyGame, resetGameInput } from '../experience/gameLifecycle.js';
import { GATE_PROBE_BUILD, gateProbeIsUnranked } from '../experience/gateProbe.js';
import { QUEST_DIAGNOSTICS_BUILD, QUEST_DIAGNOSTICS_BUILD as GATE_TRACE_BUILD, observeQuestGame, questCheckpoint, questDiagnosticsRequested } from '../experience/questDiagnostics.js';
import { audioPreference } from '../experience/audioPreference.js';
import { createQuestAudioContext, authorizeQuestAudio } from '../experience/audioContext.js';
import { gameControls } from '../game/input/controlsState.js';
import MobileRotatePrompt from './MobileRotatePrompt.jsx';
import MobileTouchControls from './MobileTouchControls.jsx';
import ObjectiveScreen from './ObjectiveScreen.jsx';
import HallOfFameModal from './HallOfFameModal.jsx';
import PauseMenuOverlay from './PauseMenuOverlay.jsx';
import ResumeCard from './ResumeCard.jsx';
import { CompletionScreen } from './ResumeQuestOverlays.jsx';
import {
  GAME_VERSION,
  createHighScoreSession,
  fetchHighScores,
  formatCompletionTime,
  getProvisionalRank,
  reportHighScoreSessionProgress,
  qualifiesForLeaderboard,
  submitHighScore,
} from '../services/highScoreService.js';

const EntryScene = ENABLE_LEGACY_GAME_INTRO ? TitleScene : GameEntryScene;
const ENTRY_SCENE_KEY = ENABLE_LEGACY_GAME_INTRO ? 'TitleScene' : 'GameEntryScene';

const CONTROLS_REMINDER_KEY = 'samurai-greg-desktop-controls-seen';

const MOBILE_CONTROL_GROUPS = [
  {
    id: 'movement',
    label: 'Move',
    keys: [
      { label: '←' },
      { label: '→' },
    ],
  },
  {
    id: 'jump',
    label: 'Jump',
    keys: [{ label: 'Tap' }],
  },
  {
    id: 'attack',
    label: 'Attack',
    keys: [{ label: 'Strike' }],
  },
  {
    id: 'dash',
    label: 'Dash',
    keys: [{ label: 'Burst' }],
  },
  {
    id: 'throw',
    label: 'Throw',
    note: '5 / life',
    keys: [{ label: 'Cast' }],
  },
  {
    id: 'defend',
    label: 'Defend',
    keys: [{ label: 'Guard' }],
  },
];

const PHASE_HELPER_COPY = {
  title: 'Begin your journey from the title screen within the game world.',
  objective: 'Read the quest briefing, then begin the journey.',
  portal: 'The final portal stirs within the realm. Step through it to complete the quest.',
  playing: 'Collect powerups to uncover the path of your resume.',
};

const MOBILE_PHASE_HELPER_COPY = {
  title: 'Begin from the title screen, then rotate when prompted.',
  rotate: 'Landscape unlocks the quest briefing.',
  objective: 'Read the quest briefing, then begin the journey.',
  portal: 'The final portal stirs within the realm. Step through it to complete the quest.',
  playing: 'Use the on-screen controls to move, jump, strike, dash, throw, and guard.',
};

function normalizeCompletionRun(payload = {}) {
  const completionTimeMs = Number(payload.completion_time_ms ?? payload.completionTimeMs ?? 0);

  if (!completionTimeMs) {
    return null;
  }

  return {
    completionTimeMs,
    completionTimeDisplay: payload.completion_time_display
      || payload.completionTimeDisplay
      || formatCompletionTime(completionTimeMs),
    deathCount: Number(payload.death_count ?? payload.deathCount ?? 0),
    codexesCollected: Number(payload.codexes_collected ?? payload.codexesCollected ?? 0),
    totalCodexes: Number(payload.total_codexes ?? payload.totalCodexes ?? LEVEL_POWERUP_IDS.length),
  };
}

function isFullscreenStage(frame) {
  return !!frame && fullscreenElement() === frame;
}

const EMPTY_COMPLETION_LEADERBOARD = {
  checked: false,
  loading: false,
  error: '',
  scores: [],
  qualified: null,
  provisionalRank: null,
};

const EMPTY_RECORD_STATE = {
  submitting: false,
  accepted: false,
  rank: null,
  message: '',
  error: '',
};

export default function GameContainer({ integrated = false, active = true, ownsPage = active, gameAnalytics, onReplayIntro, onPrepareStoryAudio, returnLabel, onReady, onPhaseChange, onVisibilityChange, onFailure }) {
  const navigate = useNavigate();
  const { state: routeState } = useLocation();
  const { enabled: desktop, expanded: desktopFullscreen, enter: enterFullscreen } = useDesktopFullscreen();
  const wasDesktopFullscreen = useRef(false);
  const [unranked] = useState(() => GATE_PROBE_BUILD || questDiagnosticsRequested());
  const gameInstanceRef = useRef(null);
  const focusFrameRef = useRef(null);
  useEffect(() => () => {
    if (focusFrameRef.current !== null) window.cancelAnimationFrame(focusFrameRef.current);
  }, []);
  const lifecycleRef = useRef(null);
  const activeRef = useRef(active);
  const bootReadyRef = useRef(false);
  const controlsOpenRef = useRef(false);
  const controlsOpener = useRef(null);
  const standaloneControlsPause = useRef(null);
  const controlsReminderShown = useRef(false);
  const blockHeldKeys = useControlsInputGuard(desktop, controlsOpenRef);
  const callbacks = useRef({});
  const [entryReady, setEntryReady] = useState(false);
  const [loadProgress, setLoadProgress] = useState(0);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const audioEnabled = useSyncExternalStore(audioPreference.subscribe, audioPreference.get) === true;
  const soundOwnership = useRef(null);
  const entryAudioRequest = useRef(null);
  const [inView, setInView] = useState(true);
  useEffect(() => { callbacks.current = { onReady, onPhaseChange, onVisibilityChange, onFailure }; });
  const gameAreaRef = useRef(null);
  const gameFrameRef = useRef(null);
  const phaserContainerRef = useRef(null);
  const lastHeroHoverAtRef = useRef(0);
  const pendingRunDeviceRef = useRef(null);
  const journeyStartRef = useRef(null);
  const [legacyAnalytics] = useState(createGameAnalytics);
  const questAnalytics = gameAnalytics ?? legacyAnalytics;
  const preserveReplayPresentation = useRef(false);
  const standaloneVictoryPaused = useRef(false);
  const runSessionRef = useRef(null);
  const recordingRef = useRef(false);
  const completionRankingsRequest = useRef(null);
  const hallOfFameRequest = useRef(null);
  const mobileDeviceRef = useRef(false);
  const landscapeRef = useRef(true);
  const [phase, setGamePhase] = useState(integrated || !ENABLE_LEGACY_GAME_INTRO ? 'loading' : 'title');
  const [startingJourney, setStartingJourney] = useState(false);
  const [victoryRevealed, setVictoryRevealed] = useState(false);
  const [replayMobileTitle, setReplayMobileTitle] = useState(false);
  const [fullscreenDismissed, setFullscreenDismissed] = useState(false);
  const [gameBootError, setGameBootError] = useState(null);
  const [rendererLost, setRendererLost] = useState(false);
  const [isGameAudioPanelOpen, setIsGameAudioPanelOpen] = useState(false);
  const [isPauseMenuOpen, setIsPauseMenuOpen] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [showControlsReminder, setShowControlsReminder] = useState(false);
  const [isHallOfFameOpen, setIsHallOfFameOpen] = useState(false);
  const [hallOfFameScores, setHallOfFameScores] = useState([]);
  const [hallOfFameLoading, setHallOfFameLoading] = useState(false);
  const [hallOfFameError, setHallOfFameError] = useState('');
  const [currentPowerup, setCurrentPowerup] = useState(null);
  const [collectedPowerups, setCollectedPowerups] = useState([]);
  const [completionPowerups, setCompletionPowerups] = useState([]);
  const [completionRun, setCompletionRun] = useState(null);
  const [completionVerified, setCompletionVerified] = useState(false);
  const [completionLeaderboard, setCompletionLeaderboard] = useState(EMPTY_COMPLETION_LEADERBOARD);
  const [recordState, setRecordState] = useState(EMPTY_RECORD_STATE);
  const { isMobileGameDevice, isLandscape } = useMobileGameDevice();
  const gamePhase = startingJourney && phase === 'objective' && isMobileGameDevice && !isLandscape
    ? 'rotate'
    : phase;
  const victoryVisible = gamePhase === 'complete';
  const mobileReplayTitle = gamePhase === 'title' && replayMobileTitle;
  const canFillViewport = integrated && isMobileGameDevice && isLandscape
    && (mobileReplayTitle || ['objective', 'playing', 'portal', 'complete'].includes(gamePhase));
  const mobileFullscreen = canFillViewport && ownsPage && !fullscreenDismissed;

  useEffect(() => {
    if (!desktop) return;
    let timer;
    const showReminder = () => {
      if (controlsReminderShown.current) return;
      controlsReminderShown.current = true;
      try {
        if (localStorage.getItem(CONTROLS_REMINDER_KEY)) return;
        localStorage.setItem(CONTROLS_REMINDER_KEY, '1');
      } catch { /* The reminder still appears once per mounted game. */ }
      setShowControlsReminder(true);
      timer = window.setTimeout(() => setShowControlsReminder(false), 4500);
    };
    eventBridge.on('game:start', showReminder);
    return () => {
      eventBridge.off('game:start', showReminder);
      window.clearTimeout(timer);
    };
  }, [desktop]);

  const loadHallOfFameScores = useCallback(async () => {
    hallOfFameRequest.current?.abort();
    const request = new AbortController();
    hallOfFameRequest.current = request;
    setHallOfFameLoading(true);
    setHallOfFameError('');

    try {
      const payload = await fetchHighScores(request.signal);
      if (!request.signal.aborted) setHallOfFameScores(payload.scores);
    } catch (error) {
      if (!request.signal.aborted) setHallOfFameError(error.message || 'The Hall of Fame could not be loaded.');
    } finally {
      if (!request.signal.aborted) setHallOfFameLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isHallOfFameOpen) {
      return;
    }

    const loadTimer = window.setTimeout(() => {
      loadHallOfFameScores();
    }, 0);

    return () => {
      window.clearTimeout(loadTimer);
      hallOfFameRequest.current?.abort();
    };
  }, [isHallOfFameOpen, loadHallOfFameScores]);

  useEffect(() => {
    if (!victoryVisible || unranked || !completionRun?.completionTimeMs) {
      return;
    }

    const request = new AbortController();
    completionRankingsRequest.current = request;

    const loadTimer = window.setTimeout(() => {
      setCompletionLeaderboard(prev => ({
        ...prev,
        loading: true,
        error: '',
      }));

      fetchHighScores(request.signal)
        .then((payload) => {
          if (request.signal.aborted) {
            return;
          }

          const { scores } = payload;
          const qualified = qualifiesForLeaderboard(scores, completionRun.completionTimeMs, payload.qualification_limit);
          const provisionalRank = qualified
            ? getProvisionalRank(scores, completionRun.completionTimeMs)
            : null;

          setCompletionLeaderboard({
            checked: true,
            loading: false,
            error: '',
            scores,
            qualified,
            provisionalRank,
          });
        })
        .catch((error) => {
          if (request.signal.aborted) {
            return;
          }

          setCompletionLeaderboard({
            checked: true,
            loading: false,
            error: error.message || 'The Hall of Fame could not be loaded.',
            scores: [],
            qualified: null,
            provisionalRank: null,
          });
        });
    }, 0);

    return () => {
      window.clearTimeout(loadTimer);
      completionRankingsRequest.current?.abort();
    };
  }, [completionRun, unranked, victoryVisible]);

  const refreshRecordedLeaderboard = useCallback(async () => {
    const runSession = runSessionRef.current;
    if (!runSession?.recorded) return;

    completionRankingsRequest.current?.abort();
    const request = new AbortController();
    completionRankingsRequest.current = request;
    setCompletionLeaderboard(prev => ({ ...prev, scores: [], loading: true, error: '' }));

    try {
      const { scores } = await fetchHighScores(request.signal);
      if (request.signal.aborted || runSessionRef.current !== runSession) return;
      setCompletionLeaderboard(prev => ({ ...prev, scores, loading: false }));
      setRecordState(prev => {
        const rankedRun = scores.find(score => score.id === prev.score?.id && !score.is_placeholder);
        return rankedRun && prev.accepted ? { ...prev, rank: rankedRun.rank } : prev;
      });
    } catch (error) {
      if (request.signal.aborted || runSessionRef.current !== runSession) return;
      setCompletionLeaderboard(prev => ({
        ...prev, loading: false, error: error.message || 'The Hall of Fame could not be refreshed.',
      }));
    }
  }, []);

  useEffect(() => {
    mobileDeviceRef.current = isMobileGameDevice;
    landscapeRef.current = isLandscape;
  }, [isMobileGameDevice, isLandscape]);

  useEffect(() => {
    const lockViewport = !integrated && isMobileGameDevice && (gamePhase !== 'title' || mobileReplayTitle);
    document.documentElement.classList.toggle('game-mobile-viewport-lock', lockViewport);
    document.body.classList.toggle('game-mobile-viewport-lock', lockViewport);

    if (lockViewport) {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    }

    return () => {
      document.documentElement.classList.remove('game-mobile-viewport-lock');
      document.body.classList.remove('game-mobile-viewport-lock');
    };
  }, [gamePhase, isMobileGameDevice, integrated, mobileReplayTitle]);

  useEffect(() => {
    if (integrated) return;
    const game = gameInstanceRef.current;
    const keyboard = game?.input?.keyboard;

    if (!keyboard) {
      return;
    }

    if (victoryVisible) {
      game.input.enabled = false;
      keyboard.removeCapture?.(GAMEPLAY_CAPTURE_KEYS);
      keyboard.enabled = false;
      resetGameInput(game, () => gameControls.resetAll());
      return () => {
        game.input.enabled = true;
        keyboard.enabled = true;
        keyboard.addCapture?.(GAMEPLAY_CAPTURE_KEYS);
      };
    }

    keyboard.enabled = true;
    keyboard.addCapture?.(GAMEPLAY_CAPTURE_KEYS);

    return undefined;
  }, [gamePhase, victoryVisible, integrated]);

  useLayoutEffect(() => {
    if (integrated) {
      lifecycleRef.current?.setVictory(victoryVisible, victoryRevealed);
      return;
    }
    const game = gameInstanceRef.current;
    const shouldSleep = victoryVisible && victoryRevealed;
    if (!game || standaloneVictoryPaused.current === shouldSleep) return;
    standaloneVictoryPaused.current = shouldSleep;
    if (shouldSleep) {
      game.pause();
      game.loop.sleep();
    } else {
      if (!controlsOpenRef.current && !game.renderer?.contextLost) game.resume();
      game.loop.wake();
    }
  }, [integrated, victoryVisible, victoryRevealed]);

  const handleVictoryRevealComplete = useCallback(() => {
    // These tracks belong to gameplay. The portal cue and any victory audio
    // can finish on the sound manager after the canvas has stopped stepping.
    const sound = gameInstanceRef.current?.sound;
    sound?.stopByKey(SFX_KEYS.GAME_BGM);
    sound?.stopByKey(SFX_KEYS.BOSS_BGM);
    setVictoryRevealed(true);
  }, []);

  useEffect(() => {
    if (!victoryVisible || !victoryRevealed) return;
    const game = gameInstanceRef.current;
    if (!game?.sound) return;
    let lastUpdate = performance.now();
    // Phaser normally advances its sound manager in PRE_STEP. Give audio its
    // own clock while sleeping so effects complete and looping tracks can loop.
    const audioClock = window.setInterval(() => {
      const now = performance.now();
      if (!game.loop.running && !document.hidden && (!integrated || activeRef.current)) {
        game.sound.update(now, now - lastUpdate);
      }
      lastUpdate = now;
    }, 50);
    return () => window.clearInterval(audioClock);
  }, [integrated, victoryVisible, victoryRevealed]);

  const syncGameActivity = useCallback(() => {
    // Phaser's scene updates dequeue the remaining preload files after the first batch.
    if (integrated) soundOwnership.current?.setActive(activeRef.current);
    lifecycleRef.current?.setActive(!bootReadyRef.current || activeRef.current);
  }, [integrated]);

  useLayoutEffect(() => {
    activeRef.current = active && inView && !document.hidden;
    syncGameActivity();
    lifecycleRef.current?.setManualPause(isPauseMenuOpen || isHallOfFameOpen || !!currentPowerup || gamePhase === 'rotate', {
      withCodexAudio: !!currentPowerup,
    });
    if (GATE_TRACE_BUILD && gamePhase === 'portal') {
      questCheckpoint('gate:ui-ownership', { active, inView, hidden: document.hidden, effectiveActive: activeRef.current });
    }
  }, [active, inView, isPauseMenuOpen, isHallOfFameOpen, currentPowerup, gamePhase, syncGameActivity]);

  useEffect(() => {
    if (!integrated) return;
    const area = gameAreaRef.current;
    const focus = () => lifecycleRef.current?.setFocused(
      document.activeElement === area
        || (document.activeElement === gameFrameRef.current && isFullscreenStage(gameFrameRef.current))
        || (document.activeElement?.tagName === 'CANVAS' && area.contains(document.activeElement))
    );
    const visibility = () => {
      activeRef.current = active && inView && !document.hidden;
      syncGameActivity();
    };
    document.addEventListener('focusin', focus);
    document.addEventListener('visibilitychange', visibility);
    focus(); visibility();
    return () => {
      document.removeEventListener('focusin', focus);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [active, inView, integrated, syncGameActivity]);

  useEffect(() => {
    if (!integrated) return;
    let areaVisible = false;
    const updateVisibility = () => {
      const visible = areaVisible || isFullscreenStage(gameFrameRef.current);
      setInView(visible);
      callbacks.current.onVisibilityChange?.(visible);
    };
    const observer = new IntersectionObserver(([entry]) => {
      areaVisible = entry.isIntersecting && entry.intersectionRatio >= .2;
      updateVisibility();
    }, { threshold: [0, .2] });
    observer.observe(gameAreaRef.current);
    fullscreenChangeEvents.forEach(type => document.addEventListener(type, updateVisibility));
    return () => {
      observer.disconnect();
      fullscreenChangeEvents.forEach(type => document.removeEventListener(type, updateVisibility));
    };
  }, [integrated]);

  useLayoutEffect(() => {
    if (!desktopFullscreen && !wasDesktopFullscreen.current) return;
    wasDesktopFullscreen.current = desktopFullscreen;
    if (!ownsPage) return;
    const area = gameAreaRef.current;
    if (!desktopFullscreen) {
      area.scrollIntoView({ block: integrated ? 'start' : 'center', behavior: 'instant' });
    }
    // An open codex or victory form can keep its focused field through the change.
    const focused = document.activeElement;
    if (!controlsOpenRef.current && !gameFrameRef.current.contains(focused)
      && !area.querySelector('[data-open-quest-controls]:focus')) area.focus({ preventScroll: true });
  }, [desktopFullscreen, integrated, ownsPage]);

  useLayoutEffect(() => {
    const frame = gameFrameRef.current;
    const mobilePortrait = integrated && isMobileGameDevice && !isLandscape;
    if (!victoryVisible || (!desktop && !mobilePortrait) || desktopFullscreen || !ownsPage || isFullscreenStage(frame)) return;
    const shell = frame?.closest('.game-stage-shell');
    if (!shell) return;
    const { top, bottom } = shell.getBoundingClientRect();
    const headerBottom = document.querySelector('.portfolio-nav')?.getBoundingClientRect().bottom ?? 0;
    if (top < headerBottom || bottom > window.innerHeight) {
      shell.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
  }, [desktop, desktopFullscreen, integrated, isLandscape, isMobileGameDevice, ownsPage, victoryVisible]);

  useEffect(() => {
    if (!desktop) return;
    const parent = gameFrameRef.current.querySelector('#phaser-container');
    if (!parent) return;
    const observer = new ResizeObserver(() => {
      const scale = gameInstanceRef.current?.scale;
      if (scale?.canvas && scale.getParentBounds()) scale.refresh();
    });
    observer.observe(parent);
    return () => observer.disconnect();
  }, [desktop, gameBootError]);

  useEffect(() => {
    const paused = rendererLost || isPauseMenuOpen || isHallOfFameOpen || !!currentPowerup || gamePhase === 'rotate';
    callbacks.current.onPhaseChange?.(gamePhase, paused);
    if (QUEST_DIAGNOSTICS_BUILD) questCheckpoint('game-phase', { phase: gamePhase, paused, codex: currentPowerup?.id });
  }, [gamePhase, isPauseMenuOpen, isHallOfFameOpen, currentPowerup, rendererLost]);

  const focusGameArea = useCallback((realign = false, alignStage = false) => {
    if (controlsOpenRef.current) return;
    if (integrated && !realign && !activeRef.current) return;
    if (mobileDeviceRef.current && !integrated) {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    } else if (!integrated) {
      gameAreaRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    if (focusFrameRef.current !== null) window.cancelAnimationFrame(focusFrameRef.current);
    const applyFocus = () => {
      focusFrameRef.current = null;
      if (controlsOpenRef.current) return;
      const frame = gameFrameRef.current;
      if (isFullscreenStage(frame)) {
        frame.focus({ preventScroll: true });
        return;
      }
      if (integrated) {
        if (document.hidden || (!realign && !activeRef.current)) return;
        if (gameAreaRef.current?.closest('[data-game-fullscreen="true"]')) {
          gameAreaRef.current.focus({ preventScroll: true });
        } else {
          focusQuestGame(alignStage ? gameAreaRef.current : undefined);
        }
        return;
      }
      gameAreaRef.current?.focus({ preventScroll: true });
    };
    focusFrameRef.current = window.requestAnimationFrame(() => {
      // The parent phase effect commits the compact header after this component.
      // Align on the following frame so both default and optional-title entry fit.
      if (integrated) focusFrameRef.current = window.requestAnimationFrame(applyFocus);
      else applyFocus();
    });
  }, [integrated]);

  useEffect(() => {
    if (desktop && !integrated && routeState?.enterQuest && !desktopFullscreen) focusGameArea();
  }, [desktop, desktopFullscreen, focusGameArea, integrated, routeState]);

  useEffect(() => {
    if (victoryVisible) return;
    if (mobileFullscreen) focusGameArea(true);
    else if (integrated && gamePhase === 'playing') focusGameArea(false, desktop && !ENABLE_LEGACY_GAME_INTRO);
  }, [desktop, integrated, mobileFullscreen, gamePhase, victoryVisible, focusGameArea]);

  useEffect(() => {
    if (!integrated) return;
    gameInstanceRef.current?.scale.refresh();
  }, [integrated, mobileFullscreen]);

  const getLevelScene = useCallback(() => {
    const levelScene = gameInstanceRef.current?.scene.getScene('Level1');

    if (!levelScene?.scene.isActive()) {
      return null;
    }

    return levelScene;
  }, []);

  const resumePhaserScene = useCallback(() => {
    const levelScene = getLevelScene();

    if (!levelScene) {
      return false;
    }

    levelScene.resumeGameplay();
    return true;
  }, [getLevelScene]);

  const reportRunProgress = useCallback((eventType, payload = {}) => {
    const session = runSessionRef.current;
    if (!session) return;

    const report = session.progress.then(() => reportHighScoreSessionProgress({
      sessionId: session.sessionId,
      submissionToken: session.submissionToken,
      eventType,
      ...payload,
    }));

    // Keep gameplay responsive and preserve event order when requests overlap.
    session.progress = report.catch(() => {});
    return report;
  }, []);

  const reportQuestCompletion = useCallback(() => {
    const session = runSessionRef.current;
    if (!session) return;

    session.completionReport ??= reportRunProgress('quest_completed').catch(error => {
      session.completionReport = null;
      throw error;
    });

    return session.completionReport;
  }, [reportRunProgress]);

  const requestMobileFullscreen = useCallback(() => {
    if (integrated || preserveReplayPresentation.current || !mobileDeviceRef.current || (GATE_PROBE_BUILD && gateProbeIsUnranked())) {
      return;
    }

    const target = gameFrameRef.current || gameAreaRef.current;
    if (!target || fullscreenElement()) {
      return;
    }

    const fullscreenRequest = fullscreenRequestFor(target);

    if (typeof fullscreenRequest !== 'function') {
      return;
    }

    fullscreenRequest.call(target)
      .catch?.(() => {});
  }, [integrated]);

  useEffect(() => {
    let disposed = false, bootTimer = null, ownedAudioContext;
    let stopDiagnostics, stopObservingRenderer;
    // Only initialize if not already done
    if (gameBootError || gameInstanceRef.current) {
      return;
    }
    bootReadyRef.current = false;

    const handleCollectibleCollected = (powerup, codexesCollected) => {
      questAnalytics.collect(powerup, codexesCollected, LEVEL_POWERUP_IDS.length);
      setCurrentPowerup(powerup);
      setCollectedPowerups(prev => prev.includes(powerup.id) ? prev : [...prev, powerup.id]);
      reportRunProgress('codex_collected', {
        codexesCollected,
        totalCodexes: LEVEL_POWERUP_IDS.length,
      });
    };

    const handlePortalOpen = () => {
      questAnalytics.portal();
      setGamePhase('portal');
    };

    const handleBossDefeated = (payload = {}) => {
      questAnalytics.defeated(payload.completion_time_ms, payload.death_count);
      reportRunProgress('boss_defeated', {
        codexesCollected: Number(payload.codexes_collected ?? payload.codexesCollected ?? LEVEL_POWERUP_IDS.length),
        totalCodexes: Number(payload.total_codexes ?? payload.totalCodexes ?? LEVEL_POWERUP_IDS.length),
      });
    };

    const handlePlayerDied = ({ zone_id: zone, death_count: deathCount, deathCount: fallbackDeathCount } = {}) => {
      questAnalytics.death(zone, deathCount ?? fallbackDeathCount);
      reportRunProgress('player_died', {
        deathCount: Number(deathCount ?? fallbackDeathCount ?? 0),
      });
    };

    const handleQuestComplete = ({ powerups = [], ...payload } = {}) => {
      const completedIds = powerups.map(powerup => powerup.id);
      const run = normalizeCompletionRun(payload);
      const session = runSessionRef.current;
      questAnalytics.complete(run, !unranked && Boolean(session?.submissionToken) && run?.codexesCollected === run?.totalCodexes);
      reportQuestCompletion()?.then(result => {
        if (!disposed && runSessionRef.current === session) setCompletionVerified(result.success === true);
      }).catch(() => {});
      setCurrentPowerup(null);
      setVictoryRevealed(false);
      setIsGameAudioPanelOpen(false);
      setCollectedPowerups(prev => (completedIds.length > 0 ? completedIds : prev));
      setCompletionPowerups(powerups);
      if (run) {
        setCompletionRun(run);
        setRecordState(EMPTY_RECORD_STATE);
      }
      setGamePhase('complete');
    };

    const handleGameAudioPanel = ({ visible = false } = {}) => {
      setIsGameAudioPanelOpen(Boolean(visible));
    };

    const handlePauseChange = ({ paused = false } = {}) => {
      setIsPauseMenuOpen(Boolean(paused));
    };

    const handleHallOfFameOpen = () => {
      questAnalytics.depart();
      void navigate('/hall-of-fame');
    };

    const handleActualStart = elapsed => {
      // Level1 now owns unlock feedback, including any late device recovery.
      entryAudioRequest.current = null;
      setAudioBlocked(false);
      const attempt = journeyStartRef.current;
      if (attempt?.dispatched) {
        preserveReplayPresentation.current = false;
        setReplayMobileTitle(false);
        setStartingJourney(false);
        setGamePhase('playing');
        const frame = gameFrameRef.current;
        if (!controlsOpenRef.current) {
          const target = isFullscreenStage(frame) ? frame : gameAreaRef.current;
          target?.focus({ preventScroll: true });
        }
        if (!integrated) focusGameArea();
      }
      questAnalytics.start(attempt?.device ?? getDeviceType(), GAME_VERSION, elapsed, attempt ? attempt.token : analytics.token());
    };
    const handleGameAudioToggle = enabled => analytics.track('audio_toggle', { audio_enabled: enabled, experience: 'game' });

    const showBriefing = () => setGamePhase(mobileDeviceRef.current && !landscapeRef.current ? 'rotate' : 'objective');

    const handleTitleBegin = ({ fromTitle } = {}) => {
      if (!integrated) questAnalytics.enter('legacy_title', getDeviceType());
      if (fromTitle && !preserveReplayPresentation.current) enterFullscreen();
      showBriefing();
    };

    const handleGameReady = async () => {
      const deviceType = pendingRunDeviceRef.current;
      if (!deviceType) {
        return;
      }

      pendingRunDeviceRef.current = null;
      if (GATE_PROBE_BUILD && gateProbeIsUnranked()) {
        runSessionRef.current = null;
        return;
      }

      if (unranked) {
        runSessionRef.current = null;
        eventBridge.emit('game:start');
        return;
      }

      try {
        const payload = await createHighScoreSession();
        if (disposed) return;
        runSessionRef.current = {
          sessionId: payload.session_id,
          submissionToken: payload.submission_token,
          deviceType,
          progress: Promise.resolve(),
        };
      } catch {
        runSessionRef.current = null;
      }

      if (!disposed) eventBridge.emit('game:start');
    };

    eventBridge.on('collectible:collected', handleCollectibleCollected);
    if (ENABLE_LEGACY_GAME_INTRO) eventBridge.on('title:begin', handleTitleBegin);
    eventBridge.on('game:ready', handleGameReady);
    eventBridge.on('game:started', handleActualStart);
    eventBridge.on('game:audio-toggle', handleGameAudioToggle);
    eventBridge.on('quest:boss-encounter', questAnalytics.boss);
    eventBridge.on('player:died', handlePlayerDied);
    eventBridge.on('quest:boss-defeated', handleBossDefeated);
    eventBridge.on('quest:portal-open', handlePortalOpen);
    eventBridge.on('quest:complete', handleQuestComplete);
    eventBridge.on('game:audio-panel', handleGameAudioPanel);
    eventBridge.on('game:pause-change', handlePauseChange);
    eventBridge.on('hall-of-fame:open', handleHallOfFameOpen);

    const fail = (error = new Error('The game could not finish loading.')) => {
      if (disposed || bootReadyRef.current) return;
      window.clearTimeout(bootTimer);
      setGameBootError(error);
      callbacks.current.onFailure?.();
    };
    const handleEntryReady = () => {
      if (disposed) return;
      window.clearTimeout(bootTimer);
      setEntryReady(true);
      if ((integrated || !ENABLE_LEGACY_GAME_INTRO) && !bootReadyRef.current) {
        showBriefing();
        if (integrated && activeRef.current) focusGameArea();
      }
      bootReadyRef.current = true;
      syncGameActivity();
      callbacks.current.onReady?.();
    };
    const handleLoadProgress = value => { if (!disposed) setLoadProgress(value); };
    const handleAudioBlocked = blocked => {
      if (!disposed) setAudioBlocked(blocked && audioPreference.get() === true);
    };
    const unsubscribeAudio = audioPreference.subscribe(() => {
      entryAudioRequest.current = null;
      handleAudioBlocked(false);
    });
    eventBridge.on('game:audio-blocked', handleAudioBlocked);
    eventBridge.on('game:entry-ready', handleEntryReady);
    eventBridge.on('game:load-error', fail);
    eventBridge.on('game:load-progress', handleLoadProgress);

    // StrictMode cancels its first effect before this task can create a game.
    queueMicrotask(() => {
      if (disposed) return;
      try {
        ownedAudioContext = integrated ? createQuestAudioContext() : undefined;
        const game = new Phaser.Game({ ...gameConfig, ...(ownedAudioContext ? { audio: { ...gameConfig.audio, context: ownedAudioContext } } : {}), scene: [EntryScene, Level1] });
        gameInstanceRef.current = game;
        game.events.once(Phaser.Core.Events.READY, () => {
          if (disposed) return;
          soundOwnership.current = audioManager.bindSoundManager(game.sound, !integrated || activeRef.current);
          if (import.meta.env.DEV) window.__traceGameAudio?.(game, eventBridge, audioManager);
          if (QUEST_DIAGNOSTICS_BUILD) stopDiagnostics = observeQuestGame(game, eventBridge);
          const renderer = game.renderer;
          if (renderer?.type !== Phaser.WEBGL) return;
          const setRendererAvailable = available => {
            setRendererLost(!available);
            if (lifecycleRef.current) lifecycleRef.current.setRendererAvailable(available);
            else if (!integrated) {
              const timer = game.scene.getScene('Level1')?.runTimer;
              if (available) {
                timer?.resumeRun('webgl-context-lost');
                if (!controlsOpenRef.current && !standaloneVictoryPaused.current) game.resume();
              } else {
                timer?.pauseRun('webgl-context-lost');
                gameControls.resetAll();
                game.pause();
              }
            }
            if (QUEST_DIAGNOSTICS_BUILD) questCheckpoint(available ? 'webgl-restored' : 'webgl-lost');
          };
          const onLost = () => setRendererAvailable(false);
          const onRestored = () => setRendererAvailable(true);
          renderer.on(Phaser.Renderer.Events.LOSE_WEBGL, onLost);
          renderer.on(Phaser.Renderer.Events.RESTORE_WEBGL, onRestored);
          stopObservingRenderer = () => {
            renderer.off(Phaser.Renderer.Events.LOSE_WEBGL, onLost);
            renderer.off(Phaser.Renderer.Events.RESTORE_WEBGL, onRestored);
          };
        });
        if (integrated) {
          game.events.once(Phaser.Core.Events.READY, () => queueMicrotask(() => {
            if (disposed) { game.loop.tick(); return; }
            lifecycleRef.current = createGameLifecycle(game, {
              captureKeys: GAMEPLAY_CAPTURE_KEYS, resetControls: () => gameControls.resetAll(), audioContext: ownedAudioContext,
              onAudioBlocked: () => handleAudioBlocked(true),
            });
            syncGameActivity();
            lifecycleRef.current.setFocused(document.activeElement === gameAreaRef.current);
          }));
        }
        bootTimer = window.setTimeout(fail, 30000);
      } catch (error) {
        ownedAudioContext?.close().catch(() => {});
        if (!disposed) {
          setGameBootError(error instanceof Error ? error : new Error('Unable to initialize the game.'));
          callbacks.current.onFailure?.();
        }
      }
    });

    // Cleanup on unmount
    return () => {
      disposed = true;
      unsubscribeAudio();
      entryAudioRequest.current = null;
      soundOwnership.current?.destroy();
      soundOwnership.current = null;
      window.clearTimeout(bootTimer);
      eventBridge.off('game:audio-blocked', handleAudioBlocked);
      eventBridge.off('game:entry-ready', handleEntryReady);
      eventBridge.off('game:load-error', fail);
      eventBridge.off('game:load-progress', handleLoadProgress);

      eventBridge.off('collectible:collected', handleCollectibleCollected);
      if (ENABLE_LEGACY_GAME_INTRO) eventBridge.off('title:begin', handleTitleBegin);
      eventBridge.off('game:ready', handleGameReady);
      eventBridge.off('game:started', handleActualStart);
      eventBridge.off('game:audio-toggle', handleGameAudioToggle);
      eventBridge.off('quest:boss-encounter', questAnalytics.boss);
      eventBridge.off('player:died', handlePlayerDied);
      eventBridge.off('quest:boss-defeated', handleBossDefeated);
      eventBridge.off('quest:portal-open', handlePortalOpen);
      eventBridge.off('quest:complete', handleQuestComplete);
      eventBridge.off('game:audio-panel', handleGameAudioPanel);
      eventBridge.off('game:pause-change', handlePauseChange);
      eventBridge.off('hall-of-fame:open', handleHallOfFameOpen);

      stopObservingRenderer?.();
      stopDiagnostics?.();
      if (gameInstanceRef.current) {
        if (lifecycleRef.current) lifecycleRef.current.destroy();
        else {
          destroyGame(gameInstanceRef.current, ownedAudioContext);
        }
        lifecycleRef.current = null;
        gameInstanceRef.current = null;
      }
    };
  }, [integrated, navigate, reportQuestCompletion, reportRunProgress, focusGameArea, enterFullscreen, unranked, syncGameActivity, gameBootError, questAnalytics]);

  useEffect(() => {
    if (gamePhase !== 'rotate' || !isMobileGameDevice || !isLandscape) {
      return;
    }

    const frame = window.requestAnimationFrame(() => {
      setGamePhase('objective');
      focusGameArea();
    });

    return () => window.cancelAnimationFrame(frame);
  }, [focusGameArea, gamePhase, isLandscape, isMobileGameDevice]);

  const continueAfterPowerup = () => {
    setCurrentPowerup(null);
    setIsGameAudioPanelOpen(false);

    window.requestAnimationFrame(() => {
      focusGameArea();

      if (!resumePhaserScene()) {
        eventBridge.emit('powerup:continue');
      }
    });
  };

  const handleHeroActionHover = useCallback(() => {
    const now = performance.now();

    if (now - lastHeroHoverAtRef.current < 160) {
      return;
    }

    lastHeroHoverAtRef.current = now;
    eventBridge.emit('ui:menu-hover');
  }, []);

  const handleHeroActionPress = useCallback(() => {
    eventBridge.emit('ui:menu-confirm');
  }, []);

  const unlockGameFromGesture = useCallback(({ focus = true } = {}) => {
    const game = gameInstanceRef.current;
    if (integrated) authorizeQuestAudio(game?.sound?.context);
    requestMobileFullscreen();
    if (!ENABLE_LEGACY_GAME_INTRO && game?.scene.isActive(ENTRY_SCENE_KEY)) {
      if (audioManager.enableMusicFromUserGesture()) {
        const request = {};
        entryAudioRequest.current = request;
        audioManager.unlockSceneAudio(game.scene.getScene(ENTRY_SCENE_KEY)).catch(() => false).then(unlocked => {
          if (entryAudioRequest.current === request && gameInstanceRef.current === game) setAudioBlocked(!unlocked);
        });
      }
    } else {
      // The fallback button can be used after Level1 has already started.
      const level = game?.scene.isActive('Level1') && game.scene.getScene('Level1');
      if (level) level.requestGameAudioUnlockAndStart({ force: true });
      else eventBridge.emit('ui:press-start');
    }
    if (focus) focusGameArea();
  }, [focusGameArea, requestMobileFullscreen, integrated]);

  const handleHeroPressStart = useCallback(() => {
    questAnalytics.enter('legacy_title', getDeviceType());
    unlockGameFromGesture();
    enterFullscreen();
  }, [enterFullscreen, questAnalytics, unlockGameFromGesture]);

  const handleHeroPlayGame = event => {
    if (!desktop || event.button !== 0 || event.metaKey || event.altKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    questAnalytics.enter(ENABLE_LEGACY_GAME_INTRO ? 'legacy_title' : 'navigation', getDeviceType());
    enterFullscreen();
  };

  const handleBeginJourney = useCallback(() => {
    if (journeyStartRef.current) return;
    journeyStartRef.current = { device: getDeviceType(), token: analytics.token(), dispatched: false };
    setStartingJourney(true);
    // Browser audio and native fullscreen need the trusted click or key activation.
    unlockGameFromGesture({ focus: false });
  }, [unlockGameFromGesture]);

  useEffect(() => {
    if (!startingJourney || gamePhase !== 'objective' || !entryReady || rendererLost || controlsOpen || isHallOfFameOpen) return;
    if (integrated && (!active || !inView)) return;
    const game = gameInstanceRef.current;
    const attempt = journeyStartRef.current;
    if (!attempt || attempt.dispatched || !game?.scene.isActive(ENTRY_SCENE_KEY)) return;

    // Keep one request across rotation and loading. Level1 acknowledges it when gameplay starts.
    attempt.dispatched = true;
    pendingRunDeviceRef.current = attempt.device;
    if (ENABLE_LEGACY_GAME_INTRO) {
      eventBridge.emit('objective:begin-journey');
    } else {
      if (!integrated) questAnalytics.enter('navigation', attempt.device);
      game.scene.stop(ENTRY_SCENE_KEY);
      game.scene.start('Level1', { autoStart: true });
    }
  }, [active, controlsOpen, entryReady, gamePhase, integrated, inView, isHallOfFameOpen, questAnalytics, rendererLost, startingJourney]);

  const closeHallOfFame = useCallback(() => {
    setIsHallOfFameOpen(false);
    if (integrated) {
      lifecycleRef.current?.setManualPause(isPauseMenuOpen);
      focusGameArea();
    }
  }, [integrated, isPauseMenuOpen, focusGameArea]);

  const handlePauseRequest = useCallback(() => {
    eventBridge.emit('game:pause-request');
  }, []);

  const openControls = event => {
    const game = gameInstanceRef.current;
    if (!game || !bootReadyRef.current || controlsOpenRef.current) return;
    controlsOpener.current = event.currentTarget;
    controlsOpenRef.current = true;
    blockHeldKeys();
    if (lifecycleRef.current) {
      lifecycleRef.current.setControlsOpen(true);
    } else {
      const keyboard = game.input.keyboard;
      standaloneControlsPause.current = { paused: game.isPaused, keyboardEnabled: keyboard.enabled };
      keyboard.enabled = false;
      resetGameInput(game, () => gameControls.resetAll());
      game.pause();
    }
    setShowControlsReminder(false);
    setControlsOpen(true);
  };

  const closeControls = () => {
    const game = gameInstanceRef.current;
    controlsOpenRef.current = false;
    setControlsOpen(false);
    if (game && standaloneControlsPause.current) {
      const { paused, keyboardEnabled } = standaloneControlsPause.current;
      standaloneControlsPause.current = null;
      game.input.keyboard.enabled = keyboardEnabled;
      if (!paused && !standaloneVictoryPaused.current && !game.renderer?.contextLost) game.resume();
    }
    lifecycleRef.current?.setControlsOpen(false);
    const returnToGame = ['playing', 'portal'].includes(gamePhase) && !isPauseMenuOpen
      && !isHallOfFameOpen && !currentPowerup;
    const target = returnToGame ? gameAreaRef.current : controlsOpener.current;
    target?.focus({ preventScroll: true });
    controlsOpener.current = null;
  };

  const handlePauseResume = useCallback(() => {
    lifecycleRef.current?.setManualPause(false);
    eventBridge.emit('game:pause-resume');
    // An explicit Resume can arrive before the visibility observer updates after fullscreen.
    if (integrated) focusGameArea(true);
  }, [integrated, focusGameArea]);

  const handlePauseRestartCheckpoint = useCallback(() => {
    lifecycleRef.current?.setManualPause(false);
    eventBridge.emit('game:pause-restart-checkpoint');
    if (integrated) focusGameArea();
  }, [integrated, focusGameArea]);

  const returnToStory = useCallback(() => {
    soundOwnership.current?.setActive(false);
    onPrepareStoryAudio?.();
    if (fullscreenElement()) exitNativeFullscreen().catch(() => {}).finally(() => onReplayIntro?.());
    else onReplayIntro?.();
  }, [onReplayIntro, onPrepareStoryAudio]);

  const handlePlayAgain = useCallback(() => {
    questAnalytics.replay();
    journeyStartRef.current = null;
    setStartingJourney(false);
    setEntryReady(false);
    // Desktop fullscreen already deduplicates requests. Keep the title's
    // existing entry behavior if the player later exits that presentation.
    preserveReplayPresentation.current = !desktopFullscreen;
    setReplayMobileTitle(ENABLE_LEGACY_GAME_INTRO && (integrated ? canFillViewport : isMobileGameDevice));
    setGamePhase(ENABLE_LEGACY_GAME_INTRO ? 'title'
      : isMobileGameDevice && !landscapeRef.current ? 'rotate' : 'objective');
    setVictoryRevealed(false);
    setCurrentPowerup(null);
    setIsPauseMenuOpen(false);
    setIsGameAudioPanelOpen(false);
    setCollectedPowerups([]);
    setCompletionPowerups([]);
    setCompletionRun(null);
    setCompletionVerified(false);
    setCompletionLeaderboard(EMPTY_COMPLETION_LEADERBOARD);
    setRecordState(EMPTY_RECORD_STATE);
    runSessionRef.current = null;
    pendingRunDeviceRef.current = null;
    const game = gameInstanceRef.current;
    game?.sound.stopByKey(SFX_KEYS.PORTAL);
    game?.scene.stop('Level1');
    game?.scene.start(ENTRY_SCENE_KEY);
    focusGameArea();
  }, [canFillViewport, desktopFullscreen, integrated, isMobileGameDevice, focusGameArea, questAnalytics]);

  const handleRecordRun = useCallback(async ({ playerName, location }) => {
    if (unranked || !completionRun?.completionTimeMs || recordingRef.current) {
      return;
    }

    const runSession = runSessionRef.current;

    if (runSession?.recorded) return;

    if (!runSession?.sessionId || !runSession?.submissionToken) {
      setRecordState({
        ...EMPTY_RECORD_STATE,
        error: 'Run verification is unavailable for this attempt. Please play again to submit a verified Hall of Fame run.',
      });
      return;
    }

    const analyticsPermission = analytics.token();
    recordingRef.current = true;
    setRecordState({
      ...EMPTY_RECORD_STATE,
      submitting: true,
    });

    try {
      await reportQuestCompletion();
      if (runSessionRef.current !== runSession) return;
      const payload = await submitHighScore({
        sessionId: runSession.sessionId,
        submissionToken: runSession.submissionToken,
        playerName,
        location,
        completionTimeMs: completionRun.completionTimeMs,
        deviceType: runSession.deviceType,
        deathCount: completionRun.deathCount,
        codexesCollected: completionRun.codexesCollected,
        totalCodexes: completionRun.totalCodexes,
      });
      if (runSessionRef.current !== runSession) return;

      if (!payload.accepted) {
        runSessionRef.current = null;
        setRecordState({
          ...EMPTY_RECORD_STATE,
          error: payload.message || 'That run no longer qualifies for the Hall of Fame.',
        });
        setCompletionLeaderboard(prev => ({
          ...prev,
          qualified: false,
        }));
        return;
      }

      setRecordState({
        submitting: false,
        accepted: true,
        rank: payload.rank,
        score: payload.score,
        message: payload.message || 'Your legend has been recorded.',
        error: '',
      });
      runSession.recorded = true;
      analytics.track('leaderboard_submit', {
        rank: payload.rank,
        completion_time_ms: completionRun.completionTimeMs,
        game_device_type: runSession.deviceType,
      }, analyticsPermission);

      void refreshRecordedLeaderboard();
    } catch (error) {
      if (runSessionRef.current !== runSession) return;
      setRecordState({
        ...EMPTY_RECORD_STATE,
        error: error.message || 'Your run could not be recorded. Please try again.',
      });
    } finally {
      recordingRef.current = false;
    }
  }, [completionRun, refreshRecordedLeaderboard, reportQuestCompletion, unranked]);

  const helperCopy = isMobileGameDevice ? MOBILE_PHASE_HELPER_COPY : PHASE_HELPER_COPY;
  const controlsHelperText = gamePhase === 'title'
    ? helperCopy.title
    : gamePhase === 'rotate'
    ? helperCopy.rotate
    : gamePhase === 'objective'
    ? helperCopy.objective
    : gamePhase === 'portal'
    ? helperCopy.portal
    : helperCopy.playing;

  const collectedPowerupObjects = resumePowerups.filter(powerup => collectedPowerups.includes(powerup.id));
  const completionList = completionPowerups.length > 0 ? completionPowerups : collectedPowerupObjects;
  const controlHeading = isMobileGameDevice ? 'Touch Codex' : 'Control Codex';
  const mobileTouchControlsVisible = (!integrated || active)
    && isMobileGameDevice
    && isLandscape
    && (gamePhase === 'playing' || gamePhase === 'portal')
    && !currentPowerup
    && !isGameAudioPanelOpen
    && !isPauseMenuOpen;
  const mobileGameplayActive = mobileTouchControlsVisible && !rendererLost && !gameBootError;
  usePreventNativeGameplayGestures(phaserContainerRef, mobileGameplayActive);

  const shellClasses = [
    'min-h-screen overflow-hidden bg-[#07080c] text-white',
    isMobileGameDevice ? 'game-shell--mobile' : 'game-shell--desktop',
    isLandscape ? 'game-shell--landscape' : 'game-shell--portrait',
    `game-phase-${gamePhase}`,
    mobileReplayTitle ? 'game-replay-title' : '',
    integrated ? 'game-shell--integrated' : '',
  ].join(' ');

  const GameContent = integrated ? "div" : "main";

  return (
    <div className={shellClasses} data-game-active={integrated ? active && !isPauseMenuOpen && !isHallOfFameOpen : undefined}
      data-game-fullscreen={mobileFullscreen || desktopFullscreen || undefined}
      data-desktop-fullscreen={desktopFullscreen || undefined}
      onPointerDownCapture={event => {
        if (integrated && activeRef.current && event.isTrusted &&
          !controlsOpenRef.current && !event.target.closest('[data-open-quest-controls]')) authorizeQuestAudio(gameInstanceRef.current?.sound?.context);
      }}
      onKeyDownCapture={event => {
        if (integrated && activeRef.current && event.isTrusted &&
          !controlsOpenRef.current && !event.target.closest('[data-open-quest-controls]')) authorizeQuestAudio(gameInstanceRef.current?.sound?.context);
      }}
      onKeyDown={event => {
        if (!integrated || !active || event.key !== 'Escape') return;
        if (isHallOfFameOpen) { event.preventDefault(); event.stopPropagation(); closeHallOfFame(); }
        else if (isPauseMenuOpen) { event.preventDefault(); event.stopPropagation(); handlePauseResume(); }
        else if (mobileFullscreen && gamePhase === 'objective') {
          event.preventDefault();
          event.stopPropagation();
          setFullscreenDismissed(true);
          focusGameArea(true);
        }
      }}>
      {!integrated && <GameHeader
        onActionHover={handleHeroActionHover}
        onActionPress={handleHeroActionPress}
        onPlayGame={handleHeroPlayGame}
        onPressStart={ENABLE_LEGACY_GAME_INTRO ? handleHeroPressStart : undefined}
        onDepart={questAnalytics.depart}
        preserveQuest={['playing', 'portal', 'complete'].includes(gamePhase)}
      />}
      {integrated && <div className="quest-entry">
        <h2>The Interactive Quest</h2>
        <nav aria-label="Game options">
          {ENABLE_LEGACY_GAME_INTRO && entryReady && !startingJourney && ['objective', 'rotate'].includes(gamePhase) && <button onClick={() => { setGamePhase('title'); focusGameArea(desktop); }}>View Title Screen</button>}
          <button disabled={!entryReady} onClick={() => {
            analytics.track('leaderboard_view', { leaderboard_view: 'overall', selected_device: 'all' });
            setIsHallOfFameOpen(true);
          }}>Hall of Fame</button>
          <button onClick={returnToStory}>{returnLabel ?? 'Replay Intro'}</button>
        </nav>
      </div>}

      <GameContent className="game-shell__main px-4 pb-10 sm:px-6 lg:pb-14">
        <section aria-label="Interactive portfolio summary" className="sr-only">
          <h2>Interactive software engineer portfolio</h2>
          <p>
            Samurai Greg is an interactive samurai-themed resume game and playable software engineer portfolio by Gregory Rzeczko.
            The experience combines React, Phaser, and Laravel to present full-stack engineering work, boss battles, resume power-ups,
            and a Hall of Fame leaderboard inside a cinematic quest.
          </p>
        </section>

        <section
          onPointerDownCapture={integrated ? event => {
            if (event.target.tagName === 'CANVAS') gameAreaRef.current?.focus({ preventScroll: true });
          } : undefined}
          id="quest-game"
          ref={gameAreaRef}
          tabIndex={-1}
          aria-label="Samurai Greg Phaser game"
          aria-describedby="game-stage-description"
          className="game-stage-section mx-auto w-full max-w-5xl scroll-mt-6 focus-visible:outline-2 focus-visible:outline-offset-8 focus-visible:outline-orange-300"
        >
          <p id="game-stage-description" className="sr-only">
            Play an interactive resume game built with React and Phaser. Explore the world, collect resume power-ups,
            defeat boss battles, and unlock portfolio details powered by a Laravel backend.
          </p>
          {!victoryVisible && <div className="game-stage-progress mb-3 text-center text-sm text-gray-400">
            Skills collected: {collectedPowerups.length} / {LEVEL_POWERUP_IDS.length}
          </div>}
          <div className="game-stage-shell relative overflow-hidden rounded-[1.65rem] border border-orange-200/12 bg-[#050607] shadow-[0_28px_95px_rgba(0,0,0,0.62),0_0_65px_rgba(251,146,60,0.08)]">
            {desktop && <DesktopFullscreenControls>
              {!victoryVisible && <ControlsButton onClick={openControls} disabled={!entryReady || !!gameBootError || rendererLost} />}
            </DesktopFullscreenControls>}
            <div
              ref={gameFrameRef}
              tabIndex={-1}
              className="game-stage-shell__frame relative aspect-[1024/600] w-full overflow-hidden bg-black"
              role="group"
              aria-label="Samurai Greg game stage"
            >
              {!gameBootError && <div ref={phaserContainerRef} id="phaser-container" className="h-full w-full bg-black"
                data-mobile-gameplay={mobileGameplayActive || undefined} aria-hidden="true" />}
              {(!integrated || active) && entryReady && !gameBootError && !rendererLost &&
                !controlsOpen && !isPauseMenuOpen && !isHallOfFameOpen && !currentPowerup &&
                ['title', 'playing', 'portal'].includes(gamePhase) && (
                <button type="button"
                  className="sr-only focus:not-sr-only focus:absolute focus:bottom-2 focus:left-2 focus:z-50 focus:rounded focus:bg-black focus:px-3 focus:py-2 focus:text-amber-100"
                  aria-label={audioEnabled ? 'Audio On — Game audio' : 'Audio Off — Game audio'}
                  aria-pressed={audioEnabled}
                  onKeyDown={event => event.stopPropagation()}
                  onKeyUp={event => event.stopPropagation()}
                  onClick={() => {
                    const game = gameInstanceRef.current;
                    if (game?.scene.isActive('Level1')) game.scene.getScene('Level1').toggleGameMusic();
                    else if (ENABLE_LEGACY_GAME_INTRO && game?.scene.isActive(ENTRY_SCENE_KEY)) game.scene.getScene(ENTRY_SCENE_KEY).toggleTitleMusic();
                  }}>
                  {audioEnabled ? 'Audio On' : 'Audio Off'}
                </button>
              )}
              {mobileFullscreen && <button type="button" className="quest-fullscreen-close" aria-label="Exit fullscreen"
                onClick={() => {
                  analytics.track('fullscreen_toggle', { fullscreen_enabled: false, experience: 'game' });
                  setFullscreenDismissed(true);
                  focusGameArea(true);
                }}>
                <X size={21} aria-hidden="true" />
              </button>}
              {gameBootError && (
                <div role="alert" className="flex h-full w-full flex-col items-center justify-center gap-4 bg-[#050607] px-6 text-center text-white">
                  <p className="text-xs font-semibold uppercase tracking-[0.28em] text-amber-200/70">Game Unavailable</p>
                  <h2 className="max-w-xl text-2xl font-bold text-amber-50 sm:text-3xl">The interactive game failed to load on this device.</h2>
                  <p className="max-w-2xl text-sm leading-6 text-white/70 sm:text-base">
                    Retry the game or open the résumé or contact page.
                  </p>
                  <button type="button" className="quest-fullscreen-open" onClick={() => setGameBootError(null)}>Retry game</button>
                </div>
              )}
              {integrated && active && audioEnabled && audioBlocked && <div className="quest-audio-gesture" role="status">
                Sound needs a tap. <button onClick={() => {
                  setAudioBlocked(false);
                  unlockGameFromGesture();
                }}>Enable audio</button>
              </div>}
              {!gameBootError && (integrated || !ENABLE_LEGACY_GAME_INTRO) && !entryReady && <div className="quest-loading quest-loading--overlay" role="status">
                <h2>Preparing the quest…</h2><p>Loading game artwork and sound: {Math.round(loadProgress * 100)}%</p>
              </div>}
              {!gameBootError && gamePhase === 'objective' && (
                <ObjectiveScreen onBeginJourney={handleBeginJourney} startingJourney={startingJourney}
                  showKeyboardGuide={desktop} />
              )}
              {!gameBootError && gamePhase === 'rotate' && (
                <MobileRotatePrompt />
              )}
              {!gameBootError && gamePhase === 'complete' && (
                <CompletionScreen
                  collectedPowerups={completionList}
                  completionRun={completionRun}
                  leaderboardState={completionLeaderboard}
                  recordState={recordState}
                  unranked={unranked}
                  completionVerified={!unranked && (completionVerified || recordState.accepted)}
                  mobile={isMobileGameDevice}
                  onRecordRun={handleRecordRun}
                  onRefreshRankings={refreshRecordedLeaderboard}
                  onPlayAgain={handlePlayAgain}
                  onRevealComplete={handleVictoryRevealComplete}
                />
              )}
              {!gameBootError && currentPowerup && (
                <ResumeCard
                  powerup={currentPowerup}
                  onContinue={continueAfterPowerup}
                  onOpenControls={desktop ? openControls : undefined}
                />
              )}
              {!gameBootError && (
                <MobileTouchControls
                  visible={mobileGameplayActive}
                  onPause={handlePauseRequest}
                />
              )}
              {!gameBootError && (
                <PauseMenuOverlay
                  open={isPauseMenuOpen}
                  isMobile={isMobileGameDevice}
                  onResume={handlePauseResume}
                  onRestartCheckpoint={handlePauseRestartCheckpoint}
                  onOpenControls={desktop ? openControls : undefined}
                  onReplayIntro={integrated ? returnToStory : undefined} returnLabel={returnLabel}
                />
              )}
              {!gameBootError && (
                <HallOfFameModal
                  open={isHallOfFameOpen}
                  scores={hallOfFameScores}
                  loading={hallOfFameLoading}
                  error={hallOfFameError}
                  onClose={closeHallOfFame}
                  onRefresh={loadHallOfFameScores}
                />
              )}
              {rendererLost && !victoryVisible && <div className="quest-loading quest-loading--overlay" role="status">
                <h2>Game graphics interrupted</h2>
                <p>The quest will resume when your browser restores graphics.</p>
                <button onClick={() => window.location.reload()}>Reload game</button>
              </div>}
              {controlsOpen && <ControlsDialog onClose={closeControls}
                showRankedClockNote={!unranked && ['playing', 'portal'].includes(gamePhase) && !isPauseMenuOpen && !currentPowerup} />}
              {showControlsReminder && ['playing', 'portal'].includes(gamePhase) && !isPauseMenuOpen && !currentPowerup && (
                <p className="quest-controls-reminder" role="status">Select <strong>Controls</strong> to see the keyboard commands.</p>
              )}
            </div>

            {canFillViewport && fullscreenDismissed && <button type="button" className="quest-fullscreen-open"
              onClick={() => {
                analytics.track('fullscreen_toggle', { fullscreen_enabled: true, experience: 'game' });
                setFullscreenDismissed(false);
              }}>
              Fullscreen
            </button>}

            {!victoryVisible && <aside
              aria-labelledby="quest-controls-heading"
              className={`game-hud-strip relative border-t border-white/6 px-3 py-3 sm:px-4 sm:py-3.5 lg:px-5 ${isMobileGameDevice ? 'game-hud-strip--mobile' : 'game-hud-strip--desktop'}`}
            >
              <div className="game-hud-strip__inner relative z-10 mx-auto max-w-[70rem]">
                <div className="game-hud-strip__topline flex flex-col items-center gap-1.5 text-center sm:gap-2 lg:flex-row lg:items-center lg:justify-between lg:text-left">
                  <p
                    id="quest-controls-heading"
                    className="game-hud-strip__eyebrow text-[0.56rem] font-semibold uppercase tracking-[0.3em] text-amber-100/55 sm:text-[0.6rem]"
                  >
                    {controlHeading}
                  </p>
                  <p className="game-hud-strip__helper text-[0.7rem] leading-4 text-white/42 sm:text-[0.74rem]">
                    {controlsHelperText}
                  </p>
                </div>

                {isMobileGameDevice ? (
                  <ul className="game-hud-strip__list mt-2.5 flex flex-wrap items-center justify-center gap-x-3 gap-y-2 sm:mt-3 sm:gap-x-4 sm:gap-y-2 lg:flex-nowrap lg:justify-between lg:gap-x-3">
                    {MOBILE_CONTROL_GROUPS.map((group, index) => (
                      <li
                        key={group.id}
                        className="game-hud-strip__item"
                        style={{ '--hud-item-delay': `${120 + (index * 35)}ms` }}
                      >
                        <div className="game-hud-strip__keys" aria-label={`${group.label} keys`}>
                          <kbd className="game-hud-keycap game-hud-keycap--combo">
                            {group.keys.map(key => key.label).join(' / ')}
                          </kbd>
                        </div>

                        <div className="game-hud-strip__meta">
                          <span className="game-hud-strip__label">{group.label}</span>
                          {group.note && <span className="game-hud-strip__note">{group.note}</span>}
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : <div className="game-hud-strip__keyboard"><KeyboardGuide /></div>}
              </div>
            </aside>}
          </div>
        </section>
      </GameContent>
      {!integrated && <SiteFooter />}
    </div>
  );
}
