import { defineConfig, devices } from '@playwright/test';
import { fileURLToPath } from 'node:url';
const artifacts = fileURLToPath(new URL('../.private/parallax-integration/m6-playwright/', import.meta.url));
export default defineConfig({
  testDir: './e2e', outputDir: artifacts, workers: 1, fullyParallel: false,
  reporter: [['list']], timeout: 45000,
  use: { baseURL: 'http://127.0.0.1:5175', trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'chromium-webgl', grep: /context loss/, use: { ...devices['Desktop Chrome'], launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }, viewport: { width: 1440, height: 900 } } },
    { name: 'webkit', use: { ...devices['Desktop Safari'], viewport: { width: 1440, height: 900 } } },
    { name: 'firefox', testMatch: ['**/polish.spec.js', '**/background-audio.spec.js'], use: { ...devices['Desktop Firefox'], viewport: { width: 1440, height: 900 } } },
    { name: 'mobile-webkit', use: { ...devices['iPhone 13'] } },
    { name: 'mobile-chromium', testMatch: '**/background-audio.spec.js', use: { ...devices['Pixel 7'] } },
  ],
  webServer: { command: 'VITE_PARALLAX_INTRO=true npm run dev -- --host 127.0.0.1 --port 5175 --strictPort', url: 'http://127.0.0.1:5175', reuseExistingServer: true },
});
