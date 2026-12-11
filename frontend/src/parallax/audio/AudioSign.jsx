import { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { AUDIO_TIMING } from './config.js';
import './audio-sign.css';

export default function AudioSign({ enabled, starting, integrated, onToggle, reducedMotion }) {
  const [swinging, setSwinging] = useState(false);
  const firstSwing = useRef(true);

  useEffect(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    let timer;
    if (enabled) firstSwing.current = false;
    function schedule() {
      if (enabled || starting || reducedMotion || media.matches || document.hidden) return;
      const { firstSwing: initialDelay, repeatSwingMin, repeatSwingMax } = AUDIO_TIMING;
      const delay = firstSwing.current ? initialDelay : repeatSwingMin + Math.random() * (repeatSwingMax - repeatSwingMin);
      timer = setTimeout(() => {
        firstSwing.current = false;
        setSwinging(true);
        schedule();
      }, delay);
    }
    function reset() {
      clearTimeout(timer);
      setSwinging(false);
      schedule();
    }
    schedule();
    media.addEventListener('change', reset);
    document.addEventListener('visibilitychange', reset);
    return () => {
      clearTimeout(timer);
      media.removeEventListener('change', reset);
      document.removeEventListener('visibilitychange', reset);
    };
  }, [enabled, starting, reducedMotion]);

  const Icon = enabled ? Volume2 : VolumeX;
  const label = enabled ? 'Audio On' : 'Audio Off';
  return (
    <button type="button" className="sg-audio-sign" data-integrated={integrated}
      aria-label={`${label} — Background audio`} aria-pressed={enabled} aria-busy={starting || undefined} onClick={onToggle}>
      <span className="sg-audio-sign__suspension" data-swinging={swinging && !enabled && !starting && !reducedMotion}
        onAnimationEnd={() => setSwinging(false)} aria-hidden="true">
        <span className="sg-audio-sign__plate">
          <Icon size={16} strokeWidth={1.65} />
          <span>{starting ? 'Starting audio' : label}</span>
        </span>
      </span>
    </button>
  );
}
