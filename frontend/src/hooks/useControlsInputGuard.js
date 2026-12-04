import { useCallback, useEffect, useRef } from 'react';

export function useControlsInputGuard(enabled, controlsOpen) {
  const heldKeys = useRef(new Set());
  const blockedKeys = useRef(new Set());

  useEffect(() => {
    if (!enabled) return;
    const held = heldKeys.current;
    const blocked = blockedKeys.current;
    const down = event => {
      if (!event.repeat) blocked.delete(event.code);
      held.add(event.code);
      if (controlsOpen.current) blocked.add(event.code);
      else if (blocked.has(event.code)) {
        // A held key must be released before it can reach gameplay again.
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    };
    const up = event => {
      held.delete(event.code);
      blocked.delete(event.code);
    };
    const blur = () => held.clear();
    window.addEventListener('keydown', down, true);
    window.addEventListener('keyup', up, true);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down, true);
      window.removeEventListener('keyup', up, true);
      window.removeEventListener('blur', blur);
      held.clear();
      blocked.clear();
    };
  }, [controlsOpen, enabled]);

  return useCallback(() => {
    heldKeys.current.forEach(key => blockedKeys.current.add(key));
  }, []);
}
