import { defineConfig } from 'vite'
import { parallaxAssets } from './tools/parallax-assets.js'
import { cinematicHtml } from './tools/cinematic-html.js'
import { pressHtml } from './tools/press-html.js'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), parallaxAssets(), cinematicHtml(), pressHtml()],
  test: { include: ["src/**/*.test.js"] },
})
