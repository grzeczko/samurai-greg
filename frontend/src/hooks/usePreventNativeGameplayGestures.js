import { useLayoutEffect } from 'react';

const nativeGestureEvents = ['contextmenu', 'selectstart', 'dragstart'];

export function usePreventNativeGameplayGestures(surfaceRef, enabled) {
  useLayoutEffect(() => {
    const surface = surfaceRef.current;
    if (!enabled || !surface) return;

    const preventNativeGesture = (event) => event.preventDefault();
    nativeGestureEvents.forEach((type) => surface.addEventListener(type, preventNativeGesture));

    return () => {
      nativeGestureEvents.forEach((type) => surface.removeEventListener(type, preventNativeGesture));
    };
  }, [surfaceRef, enabled]);
}
