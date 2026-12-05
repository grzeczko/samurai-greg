# Standalone parallax prototype

This preview preserves the standalone implementation that preceded the [integrated cinematic](../../docs/cinematic-experience.md). The production build still uses its canonical WebP artwork. The standalone HTML and JavaScript run separately from the React experience.

From the repository root, start the local preview server:

```sh
node parallax/parallax-demo/tools/serve.js
```

Open `http://localhost:8453/`. Use the chapter rail, scroll, swipe or keyboard controls to navigate. Serving the preview over HTTP allows the browser to load local WebGL textures.

The asset builder in `tools/build-assets.js` packs the New York window lights into `assets/s2_nyc_windows.webp` and records their positions in `js/manifest.js`. Asset generation and the window-lights test use Sharp. See the [architecture guide](../../docs/architecture.md) for the integrated asset pipeline.
