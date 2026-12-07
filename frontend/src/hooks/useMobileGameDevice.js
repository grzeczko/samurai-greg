import { useEffect, useState } from 'react';

function getViewportSize() {
  const visualViewport = window.visualViewport;

  return {
    width: Math.round(visualViewport?.width ?? window.innerWidth),
    height: Math.round(visualViewport?.height ?? window.innerHeight),
  };
}

function updateGameViewportCssVars() {
  if (typeof document === 'undefined') {
    return;
  }

  const { width, height } = getViewportSize();
  document.documentElement.style.setProperty('--game-visible-width', `${width}px`);
  document.documentElement.style.setProperty('--game-visible-height', `${height}px`);
}

export function getDeviceType() {
  if (typeof window === 'undefined') return 'desktop';

  const { userAgent, maxTouchPoints = 0 } = window.navigator;
  const shortestSide = Math.min(window.screen.width, window.screen.height);
  const phoneScreen = shortestSide > 0 && shortestSide < 600;

  // iPadOS can advertise itself as a Mac while retaining multi-touch.
  if (/iPad/i.test(userAgent) || (/Macintosh/i.test(userAgent) && maxTouchPoints > 1)) return 'tablet';
  if (/iPhone|iPod/i.test(userAgent)) return 'mobile';
  if (/Android/i.test(userAgent)) return /\bMobile\b/i.test(userAgent) || phoneScreen ? 'mobile' : 'tablet';
  if (/Windows NT|Macintosh|CrOS/i.test(userAgent)) return 'desktop';

  const primaryCoarse = window.matchMedia('(pointer: coarse)').matches;
  const noHover = window.matchMedia('(hover: none)').matches;
  if (primaryCoarse && noHover) return phoneScreen ? 'mobile' : 'tablet';

  return 'desktop';
}

export function getMobileGameDeviceState() {
  if (typeof window === 'undefined') {
    return {
      isMobileGameDevice: false,
      isLandscape: true,
    };
  }

  const { width, height } = getViewportSize();
  const maxTouchPoints = navigator.maxTouchPoints ?? 0;
  const primaryCoarse = window.matchMedia('(pointer: coarse)').matches;
  const anyCoarse = window.matchMedia('(any-pointer: coarse)').matches;
  const noHover = window.matchMedia('(hover: none)').matches;
  const touchCapable = maxTouchPoints > 0 || primaryCoarse || anyCoarse;
  const shortestSide = Math.min(width, height);
  const longestSide = Math.max(width, height);
  const phoneViewport = shortestSide <= 760 && longestSide <= 980;
  const tabletViewport = shortestSide <= 1024 && longestSide <= 1366;
  const likelyTablet = touchCapable && tabletViewport && (primaryCoarse || anyCoarse || noHover || maxTouchPoints > 1);
  const isMobileGameDevice = touchCapable && (phoneViewport || likelyTablet);

  return {
    isMobileGameDevice,
    isLandscape: width >= height,
  };
}

export function useMobileGameDevice() {
  const [deviceState, setDeviceState] = useState(() => getMobileGameDeviceState());

  useEffect(() => {
    const mediaQueries = [
      window.matchMedia('(pointer: coarse)'),
      window.matchMedia('(any-pointer: coarse)'),
      window.matchMedia('(hover: none)'),
    ];

    const updateDeviceState = () => {
      updateGameViewportCssVars();
      setDeviceState(getMobileGameDeviceState());
    };

    window.addEventListener('resize', updateDeviceState);
    window.addEventListener('orientationchange', updateDeviceState);
    window.visualViewport?.addEventListener('resize', updateDeviceState);
    window.screen.orientation?.addEventListener?.('change', updateDeviceState);

    mediaQueries.forEach((query) => {
      query.addEventListener?.('change', updateDeviceState);
      query.addListener?.(updateDeviceState);
    });

    updateDeviceState();

    return () => {
      window.removeEventListener('resize', updateDeviceState);
      window.removeEventListener('orientationchange', updateDeviceState);
      window.visualViewport?.removeEventListener('resize', updateDeviceState);
      window.screen.orientation?.removeEventListener?.('change', updateDeviceState);

      mediaQueries.forEach((query) => {
        query.removeEventListener?.('change', updateDeviceState);
        query.removeListener?.(updateDeviceState);
      });

      document.documentElement.style.removeProperty('--game-visible-width');
      document.documentElement.style.removeProperty('--game-visible-height');
    };
  }, []);

  return deviceState;
}
