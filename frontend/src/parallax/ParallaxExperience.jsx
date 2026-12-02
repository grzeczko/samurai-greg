import { useEffect, useRef } from 'react';
import { createParallaxEngine } from './engine/engine.js';
import './fonts.css';
import './parallax.css';

export default function ParallaxExperience({ onEngine, onProgress, onReady, onChapterChange, onComplete, onEnterGame, onExit, onAssetError, onRendererError, reducedMotion, debug = false, integrated = false, mobileDom = false }) {
  const root = useRef(null);
  const callbacks = useRef({});
  const instance = useRef(null);
  useEffect(() => { callbacks.current = { onProgress, onReady, onChapterChange, onComplete, onEnterGame, onExit, onAssetError, onRendererError, reducedMotion }; });
  useEffect(() => {
    const engine = createParallaxEngine(root.current, {
      reducedMotion: callbacks.current.reducedMotion, debug, integrated, mobileDom,
      ...Object.fromEntries(['onProgress', 'onReady', 'onChapterChange', 'onComplete', 'onEnterGame', 'onExit', 'onAssetError', 'onRendererError'].map(name => [name, (...args) => callbacks.current[name]?.(...args)])),
    });
    instance.current = engine;
    return () => { engine.destroy(); instance.current = null; };
  }, [debug, integrated, mobileDom]);
  useEffect(() => {
    onEngine?.(instance.current);
    return () => onEngine?.(null);
  }, [debug, integrated, mobileDom, onEngine]);
  useEffect(() => { instance.current?.setReducedMotion(reducedMotion); }, [reducedMotion]);
  return <section ref={root} className="sg-parallax" tabIndex={0} aria-label="Samurai Greg cinematic introduction" />;
}
