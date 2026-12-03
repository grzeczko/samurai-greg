import { useEffect, useRef, useState } from 'react';
import { createParallaxEngine } from './engine/engine.js';
import { createBackgroundAudio } from './audio/controller.js';
import { DRAW_SWORD_SAMPLE } from './audio/config.js';
import AudioSign from './audio/AudioSign.jsx';
import { QUEST_DIAGNOSTICS_BUILD, questCheckpoint } from '../experience/questDiagnostics.js';
import './fonts.css';
import './parallax.css';

export default function ParallaxExperience({ onEngine, onProgress, onReady, onChapterChange, onComplete, onEnterGame, onViewResume, onReadFullStory, onExit, onAssetError, onRendererError, progressRef, reducedMotion, debug = false, integrated = false, mobileDom = false }) {
  const root = useRef(null);
  const callbacks = useRef({});
  const instance = useRef(null);
  const audio = useRef(null);
  const [audioState, setAudioState] = useState({ visible: false, enabled: false });
  useEffect(() => { callbacks.current = { onProgress, onReady, onChapterChange, onComplete, onEnterGame, onViewResume, onReadFullStory, onExit, onAssetError, onRendererError, reducedMotion }; });
  useEffect(() => {
    if (QUEST_DIAGNOSTICS_BUILD) questCheckpoint('cinematic-initializing', { mobileDom });
    const soundtrack = createBackgroundAudio(setAudioState, { allowPreload: !mobileDom });
    let engine;
    try {
      engine = createParallaxEngine(root.current, {
        reducedMotion: callbacks.current.reducedMotion, debug, integrated, mobileDom, progressBar: progressRef?.current,
        ...Object.fromEntries(['onProgress', 'onComplete', 'onEnterGame', 'onViewResume', 'onReadFullStory', 'onExit', 'onAssetError', 'onRendererError'].map(name => [name, (...args) => callbacks.current[name]?.(...args)])),
        onStageActive: soundtrack.setActive,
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
    instance.current = engine;
    return () => {
      soundtrack.destroy();
      engine.destroy();
      if (QUEST_DIAGNOSTICS_BUILD) questCheckpoint('cinematic-disposed', { mobileDom });
      audio.current = null;
      instance.current = null;
    };
  }, [debug, integrated, mobileDom, progressRef]);
  useEffect(() => {
    onEngine?.(instance.current);
    return () => onEngine?.(null);
  }, [debug, integrated, mobileDom, onEngine]);
  useEffect(() => { instance.current?.setReducedMotion(reducedMotion); }, [reducedMotion]);
  return <>
    <section ref={root} className={mobileDom ? 'sg-parallax sg-parallax--mobile-dom' : 'sg-parallax'} tabIndex={0} aria-label="Samurai Greg cinematic introduction" />
    {audioState.visible && <AudioSign enabled={audioState.enabled} integrated={integrated}
      reducedMotion={reducedMotion} onToggle={() => audio.current?.toggle()} />}
  </>;
}
