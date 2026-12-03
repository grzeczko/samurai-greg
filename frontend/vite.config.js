import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { defineConfig, searchForWorkspaceRoot } from 'vite'
import { parallaxAssets } from './tools/parallax-assets.js'
import { cinematicHtml } from './tools/cinematic-html.js'
import { routeHtml } from './tools/route-html.js'
import { questDiagnosticHooks } from './tools/quest-diagnostic-hooks.js'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), parallaxAssets(), cinematicHtml(), routeHtml(), questDiagnosticHooks()],
  server: {
    fs: { allow: [searchForWorkspaceRoot(process.cwd()), fileURLToPath(new URL('../sounds', import.meta.url))] },
  },
  test: { include: ["src/**/*.test.js"] },
})
