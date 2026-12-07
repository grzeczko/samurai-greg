import { afterEach, expect, test, vi } from 'vitest';
import { getDeviceType } from './useMobileGameDevice.js';

afterEach(() => vi.unstubAllGlobals());

test.each([
  ['desktop', 'Macintosh', 0, [1440, 900], false, 'desktop'],
  ['touchscreen laptop with a small screen', 'Windows NT', 10, [1024, 576], false, 'desktop'],
  ['convertible Chromebook in touch mode', 'CrOS', 10, [1366, 768], true, 'desktop'],
  ['modern iPhone', 'iPhone', 5, [402, 874], true, 'mobile'],
  ['Android phone', 'Android 15; Pixel 9 Mobile', 10, [412, 915], true, 'mobile'],
  ['Android phone with reduced UA', 'Android 15', 10, [412, 915], true, 'mobile'],
  ['iPad', 'iPad', 5, [820, 1180], true, 'tablet'],
  ['desktop-style iPad Safari with a trackpad', 'Macintosh', 5, [1024, 1366], false, 'tablet'],
  ['Android tablet', 'Android 15; Pixel Tablet', 10, [800, 1280], true, 'tablet'],
  ['generic phone with a coarse primary pointer', 'Generic', 5, [380, 900], true, 'mobile'],
  ['generic tablet with a coarse primary pointer', 'Generic', 5, [800, 1200], true, 'tablet'],
])('%s keeps its category across orientation, resizing, and fullscreen', (_name, userAgent, maxTouchPoints, [width, height], touchFirst, expected) => {
  const browser = {
    navigator: { userAgent, maxTouchPoints },
    screen: { width, height },
    visualViewport: { width, height },
    matchMedia: query => ({ matches: touchFirst && ['(pointer: coarse)', '(hover: none)'].includes(query) }),
  };
  const document = { fullscreenElement: null };
  vi.stubGlobal('window', browser);
  vi.stubGlobal('document', document);

  expect(getDeviceType()).toBe(expected);
  browser.screen = { width: height, height: width };
  browser.visualViewport = { width: height, height: width };
  document.fullscreenElement = {};
  expect(getDeviceType()).toBe(expected);
  document.fullscreenElement = null;
  browser.visualViewport = { width: 390, height: 300 };
  browser.innerWidth = 390;
  browser.innerHeight = 300;
  expect(getDeviceType()).toBe(expected);
});
