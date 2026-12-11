import { defineConfig, devices } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { env } from 'node:process';
const artifacts = fileURLToPath(new URL('../.private/parallax-integration/m6-playwright/', import.meta.url));
const port = env.PLAYWRIGHT_PORT ?? '5175';
const baseURL = `http://127.0.0.1:${port}`;
export default defineConfig({
  testDir: './e2e', outputDir: artifacts, workers: 1, fullyParallel: false,
  reporter: [['list']], timeout: 45000,
  use: { baseURL, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'chromium-webgl', grep: /context loss/, use: { ...devices['Desktop Chrome'], launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }, viewport: { width: 1440, height: 900 } } },
    { name: 'webkit', use: { ...devices['Desktop Safari'], viewport: { width: 1440, height: 900 } } },
    { name: 'firefox', testMatch: ['**/analytics.spec.js', '**/begin-journey.spec.js', '**/codex.spec.js', '**/polish.spec.js', '**/background-audio.spec.js', '**/shared-audio.spec.js', '**/chapter-navigation.spec.js', '**/boss-endurance.spec.js', '**/desktop-fullscreen.spec.js', '**/desktop-controls.spec.js', '**/game-loading.spec.js'], use: { ...devices['Desktop Firefox'], viewport: { width: 1440, height: 900 } } },
    { name: 'mobile-webkit', use: { ...devices['iPhone 13'] } },
    { name: 'tablet-webkit', testMatch: '**/analytics.spec.js', grep: /banner-free|mobile chapter navigation|privacy switch/, use: { ...devices['iPad (gen 7)'] } },
    { name: 'mobile-chromium', testMatch: ['**/analytics.spec.js', '**/begin-journey.spec.js', '**/codex.spec.js', '**/background-audio.spec.js', '**/shared-audio.spec.js', '**/chapter-navigation.spec.js', '**/parallax-resize.spec.js', '**/boss-endurance.spec.js', '**/game-loading.spec.js', '**/mobile-gameplay-gestures.spec.js'], use: { ...devices['Pixel 7'] } },
  ],
  webServer: { command: `VITE_PARALLAX_INTRO=true npm run dev -- --host 127.0.0.1 --port ${port} --strictPort`, url: baseURL, reuseExistingServer: true },
});
