# Parallax demo

From the repository root, start the local preview server:

```sh
node parallax/parallax-demo/tools/serve.js
```

Open http://localhost:8453/. Opening `index.html` directly as a `file://` URL
uses a 2D cloth animation instead of WebGL: browsers can block
local images from WebGL textures.
When hosting assets on another origin, that server must allow CORS requests for
the animated cloak texture.

Use the mouse wheel or trackpad to scroll through the story at your own pace.
Drag the scrollbar at the right edge, or click its track, to scrub the story. The last tenth of the track is the closing katana sequence, so the thumb only reaches the bottom when the story has fully ended.
Swipes, arrow keys, Page Up/Down, and the chapter rail move between chapter stops.

`tools/build-assets.js` packs each NYC window and its glow into
`assets/s2_nyc_windows.webp`. It writes their positions to `window.NYC_LIGHTS`
in `js/manifest.js`, so each window can switch on and off independently. The
village window positions are defined in `js/main.js`. Asset generation and the
`node --test tools/window-lights.test.js` regression test require `sharp`.
