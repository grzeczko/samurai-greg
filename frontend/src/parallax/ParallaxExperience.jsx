import { useEffect, useRef, useState } from 'react';
import { createParallaxEngine } from './engine/engine.js';
import { readCinematicStop, saveCinematicStop } from './historyPosition.js';
import { createBackgroundAudio } from './audio/controller.js';
import { DRAW_SWORD_SAMPLE } from './audio/config.js';
import { analytics } from '../services/analyticsService.js';
import AudioSign from './audio/AudioSign.jsx';
import { QUEST_DIAGNOSTICS_BUILD, questCheckpoint } from '../experience/questDiagnostics.js';
import './fonts.css';
import './parallax.css';

export default function ParallaxExperience({ onEngine, onProgress, onReady, onChapterChange, onComplete, onEnterGame, onViewResume, onReadFullStory, onExit, onAssetError, onRendererError, prepareAudioRef, preparedMediaRef, onSettled, onStageActive, onReplay, mobileProfile, progressRef, journeyAnalytics, tablet, reducedMotion, debug = false, integrated = false, mobileDom = false }) {
  const root = useRef(null);
  const callbacks = useRef({});
  const instance = useRef(null);
  const audio = useRef(null);
  const [audioState, setAudioState] = useState({ visible: false, enabled: false });
  useEffect(() => { callbacks.current = { onProgress, onReady, onChapterChange, onComplete, onEnterGame, onViewResume, onReadFullStory, onExit, onAssetError, onRendererError, onSettled, onStageActive, onReplay, reducedMotion }; });
  useEffect(() => {
    if (QUEST_DIAGNOSTICS_BUILD) questCheckpoint('cinematic-initializing', { mobileDom });
    const soundtrack = createBackgroundAudio(setAudioState, {
      createAudio: () => preparedMediaRef?.current?.shift() ?? new Audio(),
      allowPreload: !mobileDom, mobileBudget: mobileDom && Boolean(mobileProfile),
    });
    const renderingProfile = mobileDom ? (tablet ? 'tablet_' : 'mobile_') + mobileProfile : 'desktop';
    const historyEntry = window.history.state?.key ?? 'default';
    let engine;
    try {
      engine = createParallaxEngine(root.current, {
        reducedMotion: callbacks.current.reducedMotion, debug, integrated, mobileDom, mobileProfile, progressBar: progressRef?.current,
        initialStop: integrated ? readCinematicStop() : 0,
        ...Object.fromEntries(['onProgress', 'onComplete', 'onEnterGame', 'onViewResume', 'onReadFullStory', 'onExit', 'onAssetError', 'onRendererError'].map(name => [name, (...args) => callbacks.current[name]?.(...args)])),
        onStageActive(value) {
          soundtrack.setActive(value);
          callbacks.current.onStageActive?.(value);
        },
        onSettled(stop, action) {
          if (integrated) saveCinematicStop(stop, historyEntry);
          callbacks.current.onSettled?.(stop);
          journeyAnalytics?.settle(stop, action, renderingProfile);
        },
        onNavigationRequested: journeyAnalytics?.request,
        onChapterRead: chapter => journeyAnalytics?.read(chapter, renderingProfile),
        onSwordDraw: () => journeyAnalytics?.draw(renderingProfile),
        onReplay() {
          if (integrated) saveCinematicStop(0, historyEntry);
          journeyAnalytics?.reset();
          callbacks.current.onReplay?.();
        },
        onDestination: soundtrack.setDestination,
        drawSwordDuration: DRAW_SWORD_SAMPLE.end - DRAW_SWORD_SAMPLE.start,
        onDrawSwordStart: soundtrack.startDrawSword,
        onDrawSwordEnd: soundtrack.stopDrawSword,
        onKatanaStrike: () => soundtrack.playEffect('swordSlash'),
        onResumeReveal: () => soundtrack.playEffect('resumeReveal'),
        onReady() {
          if (QUEST_DIAGNOSTICS_BUILD) questCheckpoint('cinematic-ready', { mobileDom });
          soundtrack.setReady();
          callbacks.current.onReady?.();
        },
        onChapterChange(chapter) {
          if (QUEST_DIAGNOSTICS_BUILD) questCheckpoint('cinematic-chapter', { chapter });
          soundtrack.setChapter(chapter);
          callbacks.current.onChapterChange?.(chapter);
        },
      });
    } catch (error) {
      soundtrack.destroy();
      throw error;
    }
    audio.current = soundtrack;
    if (prepareAudioRef) prepareAudioRef.current = soundtrack.prepareForReturn;
    instance.current = engine;
    return () => {
      soundtrack.destroy();
      engine.destroy();
      callbacks.current.onStageActive?.(false);
      if (QUEST_DIAGNOSTICS_BUILD) questCheckpoint('cinematic-disposed', { mobileDom });
      audio.current = null;
      if (prepareAudioRef) prepareAudioRef.current = null;
      instance.current = null;
    };
  }, [debug, integrated, mobileDom, mobileProfile, progressRef, journeyAnalytics, tablet, prepareAudioRef, preparedMediaRef]);
  useEffect(() => {
    onEngine?.(instance.current);
    return () => onEngine?.(null);
  }, [debug, integrated, mobileDom, mobileProfile, onEngine]);
  useEffect(() => { instance.current?.setReducedMotion(reducedMotion); }, [reducedMotion]);
  return <>
    <section ref={root} className={mobileDom ? 'sg-parallax sg-parallax--mobile-dom' : 'sg-parallax'} data-mobile-budget={mobileDom ? mobileProfile : undefined} tabIndex={0} aria-label="Samurai Greg cinematic introduction" />
    {audioState.visible && <AudioSign enabled={audioState.enabled} starting={audioState.starting} integrated={integrated}
      reducedMotion={reducedMotion} onToggle={() => {
        const enabled = audio.current?.toggle();
        if (integrated && typeof enabled === 'boolean') analytics.track('audio_toggle', { audio_enabled: enabled, experience: 'cinematic' });
      }} />}
  </>;
}
