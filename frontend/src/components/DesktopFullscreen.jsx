import { useCallback, useEffect, useRef, useState } from 'react';
import { analytics } from '../services/analyticsService.js';
import { X } from 'lucide-react';
import {
  DesktopFullscreenContext, exitNativeFullscreen, fullscreenChangeEvents,
  fullscreenElement, fullscreenErrorEvents, fullscreenRequestFor, useDesktopFullscreen,
} from '../experience/fullscreen.js';

export function DesktopFullscreenProvider({ enabled, children }) {
  const [expanded, setExpanded] = useState(false);
  const requested = useRef(false);
  const pending = useRef(false);
  const native = useRef(false);

  const inline = useCallback(() => {
    requested.current = false;
    setExpanded(false);
  }, []);

  const exit = useCallback((deliberate = false) => {
    if (!requested.current) return;
    if (deliberate === true) analytics.track('fullscreen_toggle', { fullscreen_enabled: false, experience: 'game' });
    if (fullscreenElement() === document.documentElement) {
      void exitNativeFullscreen().catch(() => {});
    } else {
      inline();
    }
  }, [inline]);

  const entered = useCallback(() => {
    if (!pending.current) return;
    pending.current = false;
    // The request can succeed and the browser can exit before fullscreenchange runs.
    native.current = fullscreenElement() === document.documentElement;
    if (!native.current) inline();
    else if (!requested.current) void exitNativeFullscreen().catch(() => {});
  }, [inline]);

  const enter = useCallback(() => {
    if (!enabled || requested.current || pending.current) return;
    // This target survives navigation from portfolio routes and lazy game loading.
    const target = document.documentElement;
    const request = fullscreenRequestFor(target);
    requested.current = true;
    setExpanded(true);
    analytics.track('fullscreen_toggle', { fullscreen_enabled: true, experience: 'game' });
    if (!request || fullscreenElement()) return;
    pending.current = true;
    const failed = () => { pending.current = false; };
    try {
      request.call(target)?.then(entered, failed);
    } catch {
      failed();
    }
  }, [enabled, entered]);

  useEffect(() => {
    if (!enabled) return;
    const sync = () => {
      if (fullscreenElement() === document.documentElement && pending.current) {
        entered();
      } else if (native.current && fullscreenElement() !== document.documentElement) {
        native.current = false;
        inline();
      }
    };
    const failed = event => {
      if (event.target === document.documentElement || event.target === document) pending.current = false;
    };
    const escape = event => {
      if (event.key !== 'Escape' || !requested.current || document.querySelector(':is([data-quest-controls-dialog], .share-dialog)[open]')) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      exit(true);
    };
    fullscreenChangeEvents.forEach(type => document.addEventListener(type, sync));
    fullscreenErrorEvents.forEach(type => document.addEventListener(type, failed));
    window.addEventListener('keydown', escape, true);
    return () => {
      fullscreenChangeEvents.forEach(type => document.removeEventListener(type, sync));
      fullscreenErrorEvents.forEach(type => document.removeEventListener(type, failed));
      window.removeEventListener('keydown', escape, true);
    };
  }, [enabled, entered, exit, inline]);

  return <DesktopFullscreenContext.Provider value={{ enabled, expanded, enter, exit }}>
    {children}
  </DesktopFullscreenContext.Provider>;
}

export function DesktopFullscreenControls({ children }) {
  const fullscreen = useDesktopFullscreen();
  if (!fullscreen?.enabled) return null;
  const { expanded, enter, exit } = fullscreen;
  return <div className="quest-desktop-fullscreen-controls">
    {children}
    <button type="button" className="quest-fullscreen-open" onClick={expanded ? () => exit(true) : enter}>
      {expanded ? 'Exit Full Screen' : 'Full Screen'}
    </button>
    {expanded && <button type="button" className="quest-fullscreen-close" onClick={() => exit(true)}
      aria-label="Close fullscreen and return to inline game">
      <X size={21} aria-hidden="true" />
    </button>}
  </div>;
}
