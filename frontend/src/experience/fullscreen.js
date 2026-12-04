import { createContext, useContext } from 'react';

export const fullscreenChangeEvents = ['fullscreenchange', 'webkitfullscreenchange'];
export const fullscreenErrorEvents = ['fullscreenerror', 'webkitfullscreenerror'];

export function fullscreenElement() {
  return document.fullscreenElement || document.webkitFullscreenElement;
}

export function fullscreenRequestFor(element) {
  return element?.requestFullscreen || element?.webkitRequestFullscreen;
}

export async function exitNativeFullscreen() {
  const exit = document.exitFullscreen || document.webkitExitFullscreen;
  if (fullscreenElement()) await exit?.call(document);
}

export const DesktopFullscreenContext = createContext(null);
export const useDesktopFullscreen = () => useContext(DesktopFullscreenContext);
