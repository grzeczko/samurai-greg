import { expect, it } from 'vitest';
import { selectRenderingProfile } from './renderingProfile.js';

it.each([
  ['iPhone', 'iPhone', 5, 390, 844, true, 'phone'],
  ['Linux; Android 14; Mobile', 'Linux armv8l', 5, 412, 915, true, 'phone'],
  ['iPad', 'iPad', 5, 768, 1024, true, 'tablet'],
  ['Macintosh', 'MacIntel', 5, 1024, 1366, false, 'tablet'],
  ['Linux; Android 14', 'Linux armv8l', 5, 800, 1280, false, 'tablet'],
  ['Windows NT 10.0', 'Win32', 10, 600, 900, true, 'desktop'],
  ['Windows NT 10.0', 'Win32', 0, 1920, 1080, false, 'desktop'],
  ['Macintosh', 'MacIntel', 0, 1440, 900, false, 'desktop'],
])('selects a profile for %s with platform %s and %i touch points', (userAgent, platform, maxTouchPoints, width, height, coarse, expected) => {
  const device = {
    navigator: { userAgent, platform, maxTouchPoints },
    screen: { width, height },
    matchMedia: () => ({ matches: coarse }),
  };
  expect(selectRenderingProfile(device)).toBe(expected);
  expect(selectRenderingProfile({ ...device, screen: { width: height, height: width } })).toBe(expected);
});
