import process from 'node:process';
import { defineConfig, devices } from '@playwright/test';

const apache = process.env.SEO_APACHE_BASE_URL;
const baseURL = apache || 'http://127.0.0.1:5176';

export default defineConfig({
  testDir: './e2e-production',
  outputDir: '../.private/parallax-integration/m6-production-tests',
  reporter: [['list']],
  use: { baseURL, ...devices['Desktop Chrome'] },
  webServer: apache ? undefined : {
    command: 'npm run preview -- --host 127.0.0.1 --port 5176 --strictPort',
    url: baseURL,
    reuseExistingServer: false,
  },
});
