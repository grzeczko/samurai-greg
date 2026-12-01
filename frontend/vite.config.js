import { defineConfig } from 'vite'
import { parallaxAssets } from './tools/parallax-assets.js'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), parallaxAssets()],
  test: { include: ["src/**/*.test.js"] },
})
