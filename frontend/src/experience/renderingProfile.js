export const mobileIntroPreference = 'samurai-greg-mobile-intro';
export const reducedMotionQuery = '(prefers-reduced-motion: reduce)';

export function selectRenderingProfile(device) {
  const { navigator, screen } = device;
  const { userAgent, platform, maxTouchPoints } = navigator;
  const compactScreen = Math.min(screen.width, screen.height) <= 600;

  // iPadOS can identify as a Mac even when a trackpad is the primary pointer.
  if (/iPad/i.test(userAgent) || (maxTouchPoints > 1 &&
    (/^Mac/i.test(platform) || /Macintosh/i.test(userAgent)))) return 'tablet';
  if (/iPhone|iPod/i.test(userAgent)) return 'phone';

  const android = /Android/i.test(userAgent) || navigator.userAgentData?.platform === 'Android';
  if (android && (maxTouchPoints > 0 || device.matchMedia('(any-pointer: coarse)').matches)) {
    return compactScreen ? 'phone' : 'tablet';
  }

  return 'desktop';
}
