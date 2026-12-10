import { createArtworkRenderer } from './artwork.js';
import { ASSET_CANVAS, ASSETS as SOURCE_ASSETS, NYC_LIGHTS as SOURCE_LIGHTS } from "./manifest.js";
import { template } from "./template.js";
import { CHAPTERS } from "../../data/cinematicStory.js";
import { createNavigation, STOPS, nearestStop } from "./navigation.js";
import { createLoop } from "./lifecycle.js";
import { createMobileArtwork } from "./mobileArtwork.js";
import { createDrawCadence, MOBILE_RENDERING } from "./mobileBudget.js";
let nextGradientId = 0;
export function createParallaxEngine(root, options = {}) {
  const profile = options.mobileDom ? options.mobileProfile : null;
  const budget = Object.hasOwn(MOBILE_RENDERING, profile) ? MOBILE_RENDERING[profile] : null;
  const boundMobileWorlds = options.mobileDom && Boolean(budget);
  const cadence = budget && createDrawCadence();
  const mobileArtwork = options.mobileDom ? createMobileArtwork(budget ? profile : null) : null;
  root.innerHTML = template;
  if (mobileArtwork) {
    for (const effect of ["flash", "burst", "cutGlow"]) root.querySelector(`[data-sg="${effect}"]`).remove();
  }
  if (options.integrated) root.querySelector('[data-sg="hero"]').replaceChildren();
  const cleanup = [], images = new Set(), contexts = new Map(), timers = new Set();
  let destroyed = false, active = true, visible = !document.hidden, intersecting = true;
  let readyDone = false, completed = false, lastChapter = -1;
  const media = matchMedia("(prefers-reduced-motion: reduce)");
  const ASSETS = Object.fromEntries(Object.entries(SOURCE_ASSETS).map(([key, value]) => [key, { ...value, src: (options.assetBase ?? "/parallax/") + value.src }]));
  const NYC_LIGHTS = { ...SOURCE_LIGHTS, src: (options.assetBase ?? "/parallax/") + SOURCE_LIGHTS.src };
  const listen = (el, event, fn, config) => { el.addEventListener(event, fn, config); cleanup.push(() => el.removeEventListener(event, fn, config)); };
  const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); if (!destroyed) fn(); }, ms); timers.add(id); };
  const image = () => { const img = new Image(); images.add(img); img.dataset.sgOwned = "true"; return img; };
  let seed = options.seed ?? 12345;
  const random = import.meta.env.DEV && options.debug ? () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; } : Math.random;
  const gradientId = `sg-smear-${crypto.randomUUID?.() ?? ++nextGradientId}`;
  function resource(gl, type, ...args) {
    const object = gl[`create${type}`](...args);
    if (object) contexts.get(gl).push([type, object]);
    return object;
  }
  function trackContext(canvas, gl, fallback) {
    contexts.set(gl, []);
    let lost = false;
    listen(canvas, "webglcontextlost", event => { event.preventDefault(); lost = true; if (fallback) fallback.style.display = ""; canvas.style.visibility = "hidden"; });
    // Rebuild the original shader/texture pipeline on restoration; no duplicate contexts or callbacks survive.
    listen(canvas, "webglcontextrestored", () => { if (destroyed) return; options.onContextRestored?.(); rebuild(); });
    return () => lost || destroyed;
  }
  function rebuild() {
    const t = nav.current, sq = seq, pendingStop = nav.transitioning ? nav.stop : null, shouldRun = active, wasVisible = visible, wasIntersecting = intersecting;
    api.destroy();
    const replacement = createParallaxEngine(root, { ...options, initialStop: 0, reducedMotion: motionOverride });
    replacement.render(t, sq);
    if (pendingStop !== null) replacement.goTo(pendingStop);
    if (!shouldRun) replacement.pause();
    else if (wasVisible && wasIntersecting) replacement.resume();
    api = replacement;
  }

  // =====================================================================================================
  // Samurai Greg – standalone scroll story adapted for the M2 React lifecycle.
  // Story time runs from the opening to the finale. Navigation plays to readable story stops.
  // Everything visual is a function of story time plus wall-clock time (ambient motion), except the katana
  // sequence, which plays on its own clock after the visitor draws the sword (and rewinds on reverse navigation).
  // =====================================================================================================
  const [CW, CH] = ASSET_CANVAS;        // every layer lives on this 2560×1099 scene canvas

  const OVERSCAN = 1.10;                       // art drawn 10% larger than "cover" so motion never shows edges
  const FOCUS_X = 0.60, FOCUS_X_QUEST = 0.52;  // narrow-screen crop targets (fraction of canvas width)
  const ICON_ROW = [0.125, 0.46];               // Scene 3 icon row, left/right edge (fraction of canvas width)
  let motionOverride = options.reducedMotion;
  let reduceMotion = motionOverride ?? media.matches;
  const additiveOK = CSS.supports("mix-blend-mode", "plus-lighter");

  // ---------- helpers ----------
  const $ = id => root.querySelector(`[data-sg="${id}"]`);
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const range = (t, a, b) => clamp((t - a) / (b - a));
  const ease = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  const easeOut = x => 1 - Math.pow(1 - x, 3);
  const lerp = (a, b, x) => a + (b - a) * x;
  const er = (t, a, b) => ease(range(t, a, b));
  const bump = x => Math.sin(Math.PI * clamp(x));              // 0 → 1 → 0
  // write a style only when it changed, so idle frames cost almost nothing
  const S = (el, prop, v) => { const c = el._s || (el._s = {}); if (c[prop] !== v) { c[prop] = v; el.style[prop] = v; } };
  // smooth value noise for organic flicker / gusts
  const noise = (x, seed = 0) => { const i = Math.floor(x), f = x - i, h = n => { const s = Math.sin((n + seed * 57.3) * 127.1) * 43758.5453; return s - Math.floor(s); }; const u = f * f * (3 - 2 * f); return lerp(h(i), h(i + 1), u); };

  // =====================================================================================================
  // Scene description. depth: parallax factor (0 = sky, 1 = character plane, >1 = foreground).
  // drift: [x amplitude %, y amplitude %, period s, min opacity] – slow idle motion for fog and clouds.
  // wind: horizontal travel per story unit (fraction of the canvas, + = right) – clouds and fog move with
  //       the scroll; these layers get mirrored copies on both sides so they can travel without edges.
  // =====================================================================================================
  const SETS = {
    w1: [
      { id: "sky",        a: "s1_01_sky",                 depth: 0.04 },
      { id: "clouds",     a: "s1_02_clouds_dark",         depth: 0.08, drift: [1.6, 0.25, 58, 0.85], wind: -0.07 },
      { id: "storm",      a: "s4_03_storm_sky_lightning", depth: 0.08, wind: -0.05 },
      { id: "demon",      a: "s4_04_demon_samurai",       depth: 0.12 },
      { fx: "sunglow",    depth: 0.14, box: [1050, 120, 1300, 520] },
      { id: "icons",      depth: 0.16, group: "techIcons" },
      { id: "lake",       a: "s1_06_river_lake",          depth: 0.22, overlay: "shimmer" },
      { id: "nyc",        a: "s2_07_nyc_skyline",         depth: 0.24 },
      { id: "nycLights",  depth: 0.24, group: "nycLights", blend: "screen" },
      { id: "mountains",  a: "s1_08_far_mountains",       depth: 0.20 },
      { id: "fogValley",  a: "s1_09_fog_valley",          depth: 0.30, drift: [1.4, 0.3, 46, 0.75], wind: 0.03 },
      { id: "village",    depth: 0.38, group: "village" },
      { id: "waterfall",  a: "s1_11_waterfall",           depth: 0.40, overlay: "flow" },
      { fx: "mist",       depth: 0.40, box: [500, 700, 330, 110] },
      { id: "fog1",       a: "s1_12_fog_01",              depth: 0.45, drift: [1.2, 0.4, 37, 0.7], wind: -0.045 },
      { id: "cliffs",     a: "s1_13_left_cliffs",         depth: 0.52 },
      { id: "fog2",       a: "s1_14_fog_02",              depth: 0.58, drift: [1.8, 0.5, 29, 0.6], wind: 0.05 },
      { id: "midground",  a: "s1_15_midground_terrain",   depth: 0.64 },
      { fx: "cloudshade", depth: 0.64 },
      { id: "fog3",       a: "s1_16_fog_03",              depth: 0.70, drift: [1.3, 0.35, 41, 0.7], wind: -0.06 },
      { id: "hills",      a: "s1_17_right_hills",         depth: 0.76 },
      { id: "fog4",       a: "s1_18_fog_04",              depth: 0.82, drift: [2.0, 0.5, 26, 0.55], wind: 0.06 },
      { id: "tree",       a: "s1_19_cherry_tree_torii",   depth: 1.10 },
      { id: "fog5",       a: "s1_20_fog_05",              depth: 1.00, drift: [2.2, 0.6, 23, 0.55], wind: -0.07 },
      { id: "foreground", a: "s1_21_foreground_rocks",    depth: 1.25 },
      { id: "lantern",    a: "s1_22_lantern",             depth: 1.25 },
      { id: "lanternGlow",a: "s1_23_lantern_glow",        depth: 1.25, blend: "screen" },
      { fx: "shade",      id: "shade1", depth: 0 }
    ],
    // The painted fog in these two worlds has hard cut edges, so it stays put (a slow breathing drift,
    // softened and thinned) and the moving mist comes from the procedural Mist pass over the scene.
    w5: [
      { id: "s5sky",      a: "s5_01_sunset_sky",              depth: 0.04 },
      { id: "s5haze",     a: "s5_02_haze_far",                depth: 0.10, drift: [0.5, 0.2, 55, 0.85], soft: 0.85 },
      { id: "s5fogFar",   a: "s5_03_fog_far",                 depth: 0.16, drift: [0.6, 0.2, 43, 0.8], soft: 0.75 },
      { fx: "sunglow",    depth: 0.2, box: [700, 80, 1200, 480] },
      { id: "s5mtns",     a: "s5_04_crossroads_mountains",    depth: 0.30 },
      { id: "s5fogMid",   a: "s5_05_fog_mid",                 depth: 0.45, drift: [0.7, 0.25, 31, 0.8], soft: 0.6 },
      { id: "s5path",     a: "s5_06_crossroads_path_signpost",depth: 0.80 },
      { id: "s5fogFront", a: "s5_07_fog_front",               depth: 1.15, drift: [0.8, 0.3, 27, 0.8], soft: 0.5 }
    ],
    w6: [
      { id: "s6sky",      a: "s5_01_sunset_sky",              depth: 0.04 },
      { id: "s6fogBack",  a: "s6_02_fog_background",          depth: 0.10, drift: [0.5, 0.2, 52, 0.85], soft: 0.85 },
      { id: "s6mtns",     a: "s6_03_temple_mountains",        depth: 0.22 },
      { id: "s6fogMtn",   a: "s6_04_fog_mountains",           depth: 0.32, drift: [0.6, 0.2, 39, 0.8], soft: 0.75 },
      { id: "s6fogLine",  a: "s6_05_fog_frontline",           depth: 0.44, drift: [0.7, 0.25, 30, 0.8], soft: 0.6 },
      { id: "s6temple",   a: "s6_06_temple_gate_stairs",      depth: 0.55 },
      { id: "s6lanterns", depth: 0.55, group: "templeLanterns" },
      { id: "s6fogTemple",a: "s6_07_fog_temple_front",        depth: 0.85, drift: [0.8, 0.3, 25, 0.8], soft: 0.5 },
      { id: "s6resume",   a: "s6_08_golden_resume",           depth: 0.55 },
      { id: "s6glow",     a: "s6_09_golden_resume_glow",      depth: 0.55, blend: "screen" },
      { fx: "shade",      id: "shade6", depth: 0 }
    ],
    char: [
      { id: "shadow",     a: "char_24_samurai_shadow",    depth: 1.05 },
      { id: "greg",       depth: 1.05, group: "greg" },
      { id: "slashGlow",  a: "s7_02_slash_glow",          depth: 1.05, blend: "screen" },
      // swing frames in strike order (05 → 01), each above the last; 04 is the raised pose, its blade lifted off
      { id: "swing5",     a: "s7_15_slash_frame_05",      depth: 1.05 },
      { id: "swing4",     a: "s7_14_slash_frame_04",      depth: 1.05 },
      { id: "blade",      a: "s7_04_katana_blade",        depth: 1.05 },
      { id: "swing3",     a: "s7_13_slash_frame_03",      depth: 1.05 },
      { id: "swing2",     a: "s7_12_slash_frame_02",      depth: 1.05 },
      { id: "swing1",     a: "s7_11_slash_frame_01",      depth: 1.05 },
      { id: "smear",      depth: 1.05, group: "smear" },
      { id: "glint",      depth: 1.05, group: "glint" },
      { id: "slash",      a: "s7_03_sword_slash",         depth: 1.15 }
    ]
  };
  // The opening chapters gate the loader; everything else streams in afterwards.
  const FIRST = new Set(["w1", "char"]);

  // Scene 3 disciplines, left to right as painted
  const SKILLS = ["1_frontend", "2_backend", "3_cloud", "4_aiml", "5_enterprise"];
  // Temple lanterns picked from the artwork (canvas px) – flicker independently
  const TEMPLE_LANTERNS = [[456, 493, 34], [960, 568, 30], [1032, 573, 30], [1088, 480, 26], [1280, 192, 34], [1464, 480, 26],
    [1520, 573, 30], [1600, 568, 30], [1840, 688, 46], [1896, 688, 46], [2096, 493, 34]];
  const VILLAGE_WINDOWS = [[766, 416, 15, 8], [796, 416, 9, 8], [766, 450, 13, 8], [799, 450, 11, 8],
    [831, 540, 4, 13], [843, 540, 4, 13], [855, 541, 4, 13], [875, 542, 4, 12],
    [978, 576, 7, 12], [999, 576, 7, 12], [1032, 526, 7, 13], [1053, 526, 6, 13],
    [1091, 603, 4, 8], [1114, 603, 4, 8], [1132, 602, 4, 8], [1145, 600, 4, 8], [1186, 583, 4, 8]];
  const HILT = [1560, 690];                        // where the katana leaves the scabbard
  const GUARD = [878, 281], TIP = [1390, 116];     // painted blade in the slash pose (canvas px)
  // path of the blade tip as it is drawn: out of the scabbard at the right hip, up and over into the raised guard
  const SMEAR_PATH = "M1470,1010 C1930,860 1960,330 1600,170 C1520,135 1450,120 1390,116";
  // path of the blade tip through the strike: wind-up behind the hat (frame 05), over the top (03, 02) and down
  // to the follow-through at his left (01)
  const ARC_PATH = "M1512,385 C1530,200 1480,40 1360,0 C1160,-60 990,-62 870,-32 C570,40 310,210 250,520 C222,680 238,850 268,961";
  const CUT = [[1060, 1099], [2545, 30]];          // centre line of the ink slash (canvas px)

  // =====================================================================================================
  // Build
  // =====================================================================================================
  const world = $("world");
  const stage = $("stage");
  const setEls = {};
  const L = {};              // id -> { el, depth, img }
  const order = [];
  const pending = { first: 0, firstDone: 0, lazy: [] };
  const bar = $("loadbar");
  root.classList.add("loading");

  const pct = (v, total) => (v / total * 100) + "%";
  function boxStyle(el, [x, y, w, h]) {
    el.style.left = pct(x, CW); el.style.top = pct(y, CH); el.style.width = pct(w, CW); el.style.height = pct(h, CH);
  }
  function makeImg(key, first) {
    const a = typeof key === "string" ? ASSETS[key] : key;
    const img = image();
    img.alt = ""; img.decoding = "async"; img.draggable = false;
    boxStyle(img, a.box);
    img.onerror = () => { if (!destroyed && img.hasAttribute("src")) options.onAssetError?.(img.src); };
    if (mobileArtwork) mobileArtwork.add(img, a.src, a.box);
    else if (first) {
      pending.first++;
      img.onload = img.onerror = event => {
        if (destroyed) return;
        if (event.type === "error") options.onAssetError?.(img.src);
        pending.firstDone++;
        bar.style.width = (pending.firstDone / pending.first * 100) + "%";
        if (pending.firstDone === pending.first) finishLoading();
      };
      img.src = a.src;
    } else pending.lazy.push([img, a.src]);
    return img;
  }
  // Light streaks over a copy of the art. The striped mask sits on a band that slides one stripe period while
  // the art inside slides back, so both move on the compositor and nothing repaints per frame (animating
  // mask-position repainted a full-scene layer every frame, starving raster and flickering the background).
  function fxOverlay(cls, key, first) {
    const o = document.createElement("div"); o.className = "fx " + cls;
    boxStyle(o, ASSETS[key].box);
    const band = document.createElement("div"); band.className = "fx-band";
    const img = makeImg(key, first); img.removeAttribute("style");
    band.appendChild(img); o.appendChild(band);
    return o;
  }
  function piece(parent, key, first, cls = "piece") {
    const d = document.createElement("div");
    d.className = cls;
    d.appendChild(makeImg(key, first));
    parent.appendChild(d);
    return d;
  }

  // =====================================================================================================
  // Cloak: a single painted pose bends with travelling waves, hinged at the shoulders. Keeping one
  // silhouette avoids fading or doubling the cloth when the wind changes.
  // =====================================================================================================
  const CLOAK_PAD = 70;
  const CLOAK_KEY = "char_27_cloak_frame_02";
  function Cloak(parent, key, first, fallback) {
    if (location.protocol === "file:") {
      console.warn("Using the 2D cloak animation. Serve the demo over HTTP to enable WebGL cloth effects.");
      return null;
    }
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl", { premultipliedAlpha: true, alpha: true, antialias: false }) ||
      canvas.getContext("experimental-webgl", { premultipliedAlpha: true, alpha: true });
    if (!gl) return null;
    const unavailable = trackContext(canvas, gl, typeof fallback === "undefined" ? null : fallback);
    const [x, y, w, h] = ASSETS[key].box;
    const box = [x - CLOAK_PAD, y - CLOAK_PAD, w + CLOAK_PAD * 2, h + CLOAK_PAD * 2];
    canvas.className = "cloak-gl";
    boxStyle(canvas, box);
    canvas.style.transformOrigin = "top left";
    parent.appendChild(canvas);

    const vs = `attribute vec2 p; varying vec2 v; void main() { v = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }`;
    const fs = `precision mediump float;
      varying vec2 v;
      uniform sampler2D texture;
      uniform vec4 imageBox, box;
      uniform float phase, amp;
      vec4 tex(sampler2D s, vec4 b, vec2 c) {
        vec2 uv = (c - b.xy) / b.zw;
        if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return vec4(0.0);
        return texture2D(s, uv);
      }
      void main() {
        vec2 c = box.xy + vec2(v.x, 1.0 - v.y) * box.zw;              // scene-canvas px
        // 0 at the shoulders and the emblem on his back, 1 at the trailing edge and hem
        float w = max(smoothstep(1450.0, 1980.0, c.x), 0.55 * smoothstep(600.0, 900.0, c.y) * smoothstep(1360.0, 1700.0, c.x));
        w = w * w;
        // distance along the cloth, measured from the shoulders out along the flow
        float k = (c.x - 1380.0) / 520.0 + (c.y - 300.0) / 900.0;
        float ph  = k * 7.0 - phase;
        float ph2 = k * 13.0 - phase * 1.6 + 1.7;
        float ph3 = (c.y - 300.0) / 140.0 - phase * 0.7;      // slow vertical ripple along the hem
        float billow = sin(phase - (c.y - 300.0) / 260.0);
        vec2 d = vec2(0.75 * billow + 0.20 * cos(ph), 0.65 * sin(ph) + 0.20 * sin(ph2) + 0.15 * sin(ph3)) * amp * w;
        gl_FragColor = tex(texture, imageBox, c - d);
      }`;
    const sh = (type, src) => { const s = resource(gl, "Shader", type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const prog = resource(gl, "Program");
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.warn("WebGL cloak shader failed to link:", gl.getProgramInfoLog(prog));
      canvas.remove(); return null;
    }
    gl.useProgram(prog);
    const buf = resource(gl, "Buffer");
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "p");
    gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const U = n => gl.getUniformLocation(prog, n);
    const u = { phase: U("phase"), amp: U("amp"), box: U("box") };
    gl.uniform4f(u.box, ...box);
    gl.uniform4f(U("imageBox"), ...ASSETS[key].box);
    gl.uniform1i(U("texture"), 0);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    let loaded = false, failed = false;
    const finish = () => {
      if (!first) return;
      pending.firstDone++;
      bar.style.width = (pending.firstDone / pending.first * 100) + "%";
      if (pending.firstDone === pending.first) finishLoading();
    };
    const fail = (message, error) => {
      if (failed) return;
      failed = true;
      canvas.remove();
      fallback.style.display = "";
      if (error) console.warn(message, error);
      else console.warn(message);
    };
    const tx = resource(gl, "Texture");
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tx);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    ["TEXTURE_WRAP_S", "TEXTURE_WRAP_T"].forEach(p => gl.texParameteri(gl.TEXTURE_2D, gl[p], gl.CLAMP_TO_EDGE));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    const img = image();
    img.crossOrigin = "anonymous";
    if (first) pending.first++;
    img.onload = () => {
      if (destroyed) return;
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tx);
      try {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        loaded = true;
      } catch (error) {
        if (error.name !== "SecurityError") throw error;
        fail(`WebGL cannot use cloak texture ${img.src}; check the asset server's CORS settings.`, error);
      }
      finish();
    };
    img.onerror = () => {
      if (destroyed) return; options.onAssetError?.(img.src);
      fail(`Failed to load cloak texture ${img.src}; check the asset URL and CORS settings.`);
      finish();
    };
    img.src = ASSETS[key].src;
    let scale = 0, previousSceneScale = 0, previousDpr = 0;
    gl.clearColor(0, 0, 0, 0);
    return {
      resize(sceneScale, cameraScale) {
        const dpr = devicePixelRatio || 1;
        const base = sceneScale * Math.min(dpr, 2);
        const s = clamp(base * cameraScale, 0.35, 1.25);
        if (sceneScale === previousSceneScale && dpr === previousDpr && Math.abs(s - scale) < 0.02) return;
        previousSceneScale = sceneScale;
        previousDpr = dpr;
        scale = s;
        // Reserve the camera's maximum zoom for this layout (quest, anticipation,
        // draw and idle sway). The active viewport keeps the original sample grid.
        const capacity = clamp(base * Math.max(1.17, cameraScale), 0.35, 1.25);
        const backingW = Math.round(box[2] * capacity), backingH = Math.round(box[3] * capacity);
        if (canvas.width !== backingW) canvas.width = backingW;
        if (canvas.height !== backingH) canvas.height = backingH;
        const w = Math.round(box[2] * s), h = Math.round(box[3] * s);
        if (w === backingW && h === backingH) {
          canvas.style.width = pct(box[2], CW);
          canvas.style.height = pct(box[3], CH);
          canvas.style.transform = "";
        } else {
          // A native-pixel layer avoids a second resample. Snap both edges of the
          // authored box before mapping the live top-left subrectangle onto it.
          const pixels = sceneScale * dpr;
          const targetW = Math.round((box[0] + box[2]) * pixels) - Math.round(box[0] * pixels);
          const targetH = Math.round((box[1] + box[3]) * pixels) - Math.round(box[1] * pixels);
          canvas.style.width = `${backingW / dpr}px`;
          canvas.style.height = `${backingH / dpr}px`;
          canvas.style.transform = `scale(${targetW / w}, ${targetH / h})`;
        }
        gl.viewport(0, backingH - h, w, h);
      },
      render(phase, amp) {
        if (unavailable() || failed || !loaded) return;
        gl.uniform1f(u.phase, phase);
        gl.uniform1f(u.amp, amp);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        fallback.style.display = "none";
      },
      canvas
    };
  }

  function CloakFallback(parent, img) {
    const [x, y, w, h] = ASSETS[CLOAK_KEY].box;
    const strips = profile === "low" ? 8 : mobileArtwork ? 12 : 24;
    const scale = budget?.detailScale ?? 1;
    const width = w + CLOAK_PAD * 2;
    let lastPaint = -Infinity;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      console.warn("Canvas 2D is unavailable; using the static cloak.");
      return null;
    }
    canvas.className = "cloak-fallback";
    canvas.width = Math.round(width * scale); canvas.height = Math.round(h * scale);
    canvas.style.visibility = "hidden";
    boxStyle(canvas, [x - CLOAK_PAD, y, width, h]);
    parent.appendChild(canvas);
    return {
      render(phase, amp, time) {
        if (mobileArtwork && time - lastPaint < 32) return;
        if (!img.complete || !img.naturalWidth) return;
        if (mobileArtwork) lastPaint = time;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        const sx = canvas.width / width, sy = canvas.height / h;
        const offset = v => {
          const bend = clamp((v - 0.08) / 0.67);
          const weight = bend * bend * (3 - 2 * bend);
          return weight * amp * (0.8 * Math.sin(phase - 2 * v) + 0.2 * Math.sin(phase * 1.6 - 4 * v));
        };
        // Adjacent strips share their edge offsets, keeping the cloth continuous as it bends.
        for (let i = 0; i < strips; i++) {
          const top = Math.round(i * h / strips), bottom = Math.round((i + 1) * h / strips), height = bottom - top;
          const left = offset(top / h), right = offset(bottom / h);
          if (budget) {
            // Fractional strip edges can expose the cleared bitmap between draws.
            // Share whole backing rows while keeping the horizontal bend continuous.
            const row = Math.round(top * sy), rows = Math.round(bottom * sy) - row;
            ctx.setTransform(sx, 0, sx * (right - left) / rows, 1, sx * (CLOAK_PAD + left), row);
            ctx.drawImage(img, 0, top, w, height, 0, 0, w, rows);
          } else {
            const slope = (right - left) / height;
            ctx.setTransform(sx, 0, sx * slope, sy, sx * (CLOAK_PAD + left - slope * top), 0);
            ctx.drawImage(img, 0, top, w, height, 0, top, w, height);
          }
        }
        canvas.style.visibility = "visible";
        img.style.visibility = "hidden";
      }
    };
  }

  // =====================================================================================================
  // Mist: procedural volumetric fog – domain-warped noise in three depths, each drifting at its own
  // parallax – drawn at low resolution over the scene (fog is soft, so the upscale is invisible). It rolls
  // in to carry the Darkness → Crossroads and Crossroads → Temple changes, and lies low over those worlds.
  // =====================================================================================================
  function Mist(canvas) {
    const gl = canvas.getContext("webgl", { premultipliedAlpha: true, alpha: true, antialias: false });
    if (!gl) return null;
    const unavailable = trackContext(canvas, gl, null);
    const vs = `attribute vec2 p; varying vec2 v; void main() { v = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }`;
    const fs = `precision mediump float;
      varying vec2 v;
      uniform float time, dens, cover, aspect, shift;
      uniform vec3 lit, dark;
      float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.02 + vec2(1.7, 9.2); a *= 0.5; } return s; }
      void main() {
        vec2 uv = vec2(v.x * aspect, 1.0 - v.y);                   // y runs down the screen
        vec3 col = vec3(0.0); float acc = 0.0;
        for (int k = 2; k >= 0; k--) {                             // far → near, each laid over the last
          float fk = float(k);
          vec2 p = uv * (1.3 + fk * 0.9) + vec2(time * (0.018 + fk * 0.014) + shift * (0.4 + fk * 0.5), fk * 3.7);
          vec2 q = vec2(fbm(p + vec2(0.0, time * 0.03)), fbm(p + vec2(5.2, 1.3) - time * 0.025));
          float n = fbm(p + 1.6 * q);
          // banks lie low over the ground (nearer banks lower); "cover" lifts them until they fill the frame
          float band = mix(smoothstep(0.28 + 0.12 * fk, 1.0, uv.y), 1.0, cover);
          float a = clamp(smoothstep(0.42 - 0.25 * cover, 0.9, n) * band * dens * (0.5 + 0.25 * fk), 0.0, 1.0);
          vec3 c = mix(dark, lit, smoothstep(0.3, 0.85, n + 0.15 * q.x));   // lit crests, shadowed hollows
          col = col * (1.0 - a) + c * a; acc = acc * (1.0 - a) + a;
        }
        gl_FragColor = vec4(col, acc);
      }`;
    const sh = (type, src) => { const s = resource(gl, "Shader", type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const prog = resource(gl, "Program");
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, resource(gl, "Buffer"));
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "p");
    gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const u = {}; ["time", "dens", "cover", "aspect", "shift", "lit", "dark"].forEach(n => u[n] = gl.getUniformLocation(prog, n));
    gl.clearColor(0, 0, 0, 0);
    let shown = true;
    return {
      resize(w, h) {
        const width = Math.max(64, Math.round(w * 0.38)), height = Math.max(36, Math.round(h * 0.38));
        if (canvas.width !== width) canvas.width = width;
        if (canvas.height !== height) canvas.height = height;
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.uniform1f(u.aspect, w / h);
      },
      render(time, dens, cover, shift, lit, dark) {
        if (unavailable()) return;
        const on = dens > 0.004;
        if (on !== shown) { shown = on; canvas.style.visibility = on ? "visible" : "hidden"; }
        if (!on) return;
        gl.uniform1f(u.time, time); gl.uniform1f(u.dens, dens); gl.uniform1f(u.cover, cover); gl.uniform1f(u.shift, shift);
        gl.uniform3fv(u.lit, lit); gl.uniform3fv(u.dark, dark);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
    };
  }

  // Build disjoint backing-pixel rectangles once. Merging intersecting windows
  // keeps overdraw in atlas order without clipping a sprite or drawing it twice.
  function cityPaintRegions(windows, box, canvas) {
    const sx = canvas.width / box[2], sy = canvas.height / box[3];
    const regions = [], byWindow = [];
    windows.forEach(([x, y, w, h], index) => {
      const area = {
        left: Math.floor((x - box[0]) * sx) - 1, top: Math.floor((y - box[1]) * sy) - 1,
        right: Math.ceil((x + w - box[0]) * sx) + 1, bottom: Math.ceil((y + h - box[1]) * sy) + 1,
        windows: [index], dirty: false,
      };
      // A union can touch an earlier rectangle. Recheck until the union is isolated.
      for (let i = 0; i < regions.length;) {
        const other = regions[i];
        if (area.left >= other.right || other.left >= area.right ||
            area.top >= other.bottom || other.top >= area.bottom) { i++; continue; }
        area.left = Math.min(area.left, other.left); area.top = Math.min(area.top, other.top);
        area.right = Math.max(area.right, other.right); area.bottom = Math.max(area.bottom, other.bottom);
        area.windows.push(...other.windows);
        regions.splice(i, 1); i = 0;
      }
      regions.push(area);
    });
    for (const region of regions) for (const index of region.windows) byWindow[index] = region;
    return { regions, byWindow };
  }

  const GROUPS = {
    nycLights(inner, first) {
      const wins = NYC_LIGHTS.windows;
      const x0 = Math.min(...wins.map(w => w[0])), y0 = Math.min(...wins.map(w => w[1]));
      const box = [x0, y0, Math.max(...wins.map(w => w[0] + w[2])) - x0, Math.max(...wins.map(w => w[1] + w[3])) - y0];
      const canvas = document.createElement("canvas");
      canvas.className = "nyc-lights";
      const scale = budget?.detailScale ?? 1;
      canvas.width = Math.round(box[2] * scale); canvas.height = Math.round(box[3] * scale);
      boxStyle(canvas, box);
      inner.appendChild(canvas);
      const ctx = canvas.getContext("2d");
      if (budget) ctx.setTransform(canvas.width / box[2], 0, 0, canvas.height / box[3], 0, 0);
      const atlas = makeImg({ src: NYC_LIGHTS.src, box }, first);
      const paint = budget ? cityPaintRegions(wins, box, canvas) : null;
      return { canvas, ctx, atlas, box, paint, alpha: new Float32Array(wins.length).fill(-1), drawn: false };
    },
    village(inner, first) {
      inner.appendChild(makeImg("s1_10_village_pagodas", first));
      const NS = "http://www.w3.org/2000/svg";
      const svg = document.createElementNS(NS, "svg");
      svg.setAttribute("viewBox", `0 0 ${CW} ${CH}`);
      svg.setAttribute("class", "village-lights");
      svg.setAttribute("aria-hidden", "true");
      VILLAGE_WINDOWS.forEach(([x, y, w, h], i) => {
        const window = document.createElementNS(NS, "rect");
        window.setAttribute("x", x); window.setAttribute("y", y);
        window.setAttribute("width", w); window.setAttribute("height", h);
        window.setAttribute("rx", Math.min(w, h) * 0.35);
        window.style.setProperty("--dur", (3.5 + (i * 1.73) % 4).toFixed(2) + "s");
        window.style.setProperty("--delay", (-(i * 1.37) % 7).toFixed(2) + "s");
        svg.appendChild(window);
      });
      inner.appendChild(svg);
      return svg;
    },
    techIcons(inner, first) {
      if (additiveOK) inner.classList.add("additive");
      return SKILLS.map(s => ({
        beam: piece(inner, "s3_beam_" + s, first), line: piece(inner, "s3_line_" + s, first),
        halo: piece(inner, "s3_halo_" + s, first), icon: piece(inner, "s3_icon_" + s, first),
        label: piece(inner, "s3_label_" + s, first)
      }));
    },
    greg(inner, first) {
      const body = piece(inner, "char_26_samurai_body", first);
      const fallback = piece(inner, CLOAK_KEY, first);
      const cloakImg = fallback.firstElementChild;
      const cloth = CloakFallback(fallback, cloakImg);
      const gl = mobileArtwork ? null : Cloak(inner, CLOAK_KEY, first, fallback);
      return { body, gl, fallback, cloth };
    },
    smear(inner) {
      const NS = "http://www.w3.org/2000/svg";
      const svg = document.createElementNS(NS, "svg");
      svg.setAttribute("viewBox", `0 0 ${CW} ${CH}`); svg.setAttribute("class", "fx-smear");
      svg.innerHTML = `<defs><linearGradient id="${gradientId}" gradientUnits="userSpaceOnUse" x1="1470" y1="1010" x2="1390" y2="116">
        <stop offset="0" stop-color="#ffd9a0" stop-opacity="0"/><stop offset=".6" stop-color="#fff1d6" stop-opacity=".7"/><stop offset="1" stop-color="#fffaf0"/></linearGradient></defs>
        <g class="draw"><path class="glow" style="stroke:url(#${gradientId})" d="${SMEAR_PATH}"/><path class="core" style="stroke:url(#${gradientId})" d="${SMEAR_PATH}"/></g>
        <g class="arc"><path class="arc-glow" d="${ARC_PATH}"/><path class="arc-core" d="${ARC_PATH}"/></g>`;
      inner.appendChild(svg);
      const [draw, arc] = svg.querySelectorAll("g");
      const paths = [...draw.querySelectorAll("path")], arcPaths = [...arc.querySelectorAll("path")];
      const len = p => p.getTotalLength ? p.getTotalLength() : 0;
      return { draw, paths, len: len(paths[0]) || 1800, arc, arcPaths, arcLen: len(arcPaths[0]) || 2600 };
    },
    templeLanterns(inner) {
      return TEMPLE_LANTERNS.map(([x, y, r], i) => {
        const d = document.createElement("div");
        d.className = "fx fx-lantern";
        d.style.left = pct(x, CW); d.style.top = pct(y, CH); d.style.width = pct(r * 2, CW); d.style.aspectRatio = "1";
        d.style.setProperty("--dur", (1.7 + (i * 0.37) % 1.4).toFixed(2) + "s");
        d.style.setProperty("--delay", (-i * 0.53).toFixed(2) + "s");
        inner.appendChild(d);
        return d;
      });
    },
    glint(inner) {
      const make = ([x, y]) => {
        const d = document.createElement("div");
        d.className = "fx fx-glint";
        d.style.left = pct(x, CW); d.style.top = pct(y, CH);
        inner.appendChild(d);
        return d;
      };
      return { hilt: make(HILT), blade: make(GUARD) };   // the blade gleam travels guard → tip
    }
  };
  const FX = {
    sunglow: (d, l) => { d.className = "fx fx-sunglow"; boxStyle(d, l.box); },
    mist: (d, l) => { d.className = "fx fx-mist"; boxStyle(d, l.box); },
    cloudshade: d => { d.className = "fx fx-cloudshade"; },
    shade: d => { d.className = "fx fx-shade"; }
  };

  for (const [set, list] of Object.entries(SETS)) {
    const s = document.createElement("div");
    s.className = "set"; s.dataset.sg = "set-" + set;
    world.appendChild(s);
    setEls[set] = s;
    const first = FIRST.has(set);
    for (const l of list) {
      if (mobileArtwork && !mobileArtwork.includes(l.id ?? l.fx)) continue;
      // Keep the CSS drift without creating mirrored wind copies on phones.
      const wind = mobileArtwork && (l.id === "clouds" || l.id === "fogValley") ? null : l.wind;
      const d = document.createElement("div");
      d.className = "layer";
      const inner = document.createElement("div");
      inner.className = "anim";
      let windEl = null;
      if (wind) {           // extra wrapper carries the scroll-driven travel; inner keeps the idle drift
        windEl = document.createElement("div");
        windEl.className = "anim";
        windEl.appendChild(inner);
        d.appendChild(windEl);
      } else d.appendChild(inner);
      s.appendChild(d);
      const rec = { el: d, inner, set, depth: l.depth, windEl, wind };
      if (l.fx) { FX[l.fx](inner, l); }
      else if (l.group) { rec.parts = GROUPS[l.group](inner, first); }
      else {
        rec.img = makeImg(l.a, first);
        inner.appendChild(rec.img);
        if (wind) {
          // mirrored copies either side of the canvas: the layer can travel a full width without showing an edge
          const [x, y, w, h] = ASSETS[l.a].box;
          for (const mx of [-(x + w), 2 * CW - (x + w)]) {
            const m = makeImg(l.a, false);
            boxStyle(m, [mx, y, w, h]);
            m.style.transform = "scaleX(-1)";
            inner.appendChild(m);
          }
        }
        if (l.overlay === "flow") {
          inner.appendChild(fxOverlay("fx-flow", l.a, first));
          if (profile !== "low") inner.appendChild(fxOverlay("fx-flow slow", l.a, first));
        }
        if (l.overlay === "shimmer") inner.appendChild(fxOverlay("fx-shimmer", l.a, false));
      }
      // Only these sprite planes contain a single cropped image. The blade also owns
      // a moving gleam, so its bounds must not be inferred from the image alone.
      if (boundMobileWorlds && set === "char" && l.a && (l.id.startsWith("swing") || l.id === "slash" || l.id === "slashGlow")) {
        rec.swordPaintBox = ASSETS[l.a].box;
      }
      if (l.blend) d.style.mixBlendMode = l.blend;
      if (l.soft) {
        rec.o = l.soft;
        if (!mobileArtwork) inner.classList.add("soft");
      }
      if (l.drift) {
        const [dx, dy, dur, o0] = l.drift;
        inner.classList.add("drift");
        inner.style.setProperty("--dx", dx + "%"); inner.style.setProperty("--dy", dy + "%");
        inner.style.setProperty("--dur", dur + "s"); inner.style.setProperty("--o0", o0);
        inner.style.setProperty("--delay", (-(dur * ((dx * 7.3) % 1))).toFixed(1) + "s");
      }
      const id = l.id || l.fx + order.length;
      L[id] = rec;
      order.push(id);
    }
  }
  const drawArtwork = mobileArtwork ? null : createArtworkRenderer(L, SETS, ASSETS, CW, CH, cleanup, S);
  const mist = mobileArtwork ? null : Mist($("mist"));
  if (mobileArtwork) $("mist").remove();
  // golden résumé light sits inside the temple set so it inherits that set's camera
  const resumeLight = mobileArtwork ? null : document.createElement("div");
  if (resumeLight) {
    resumeLight.dataset.sg = "resumeLight";
    setEls.w6.appendChild(resumeLight);
  }

  function finishLoading() {
    if (destroyed || readyDone) return; readyDone = true;
    const reveal = () => {
      $("loader").classList.add("done");
      root.classList.remove("loading");
    };
    if (mobileArtwork) reveal();
    else later(reveal, 300);
    pending.lazy.forEach(([im, src]) => im.src = src);
    options.onReady?.();
  }

  // =====================================================================================================
  // Layout
  // =====================================================================================================
  let vw, vh, artW, artH, maxShift, narrow, pixelRatio, mobileIconScale = 1;
  let swordShots;
  let viewportDirty = true;
  function layout() {
    const width = root.clientWidth, height = root.clientHeight;
    const dpr = devicePixelRatio || 1;
    if (!width || !height || width === vw && height === vh && dpr === pixelRatio) return false;
    vw = width; vh = height; pixelRatio = dpr;
    const cover = Math.max(vw / CW, vh / CH) * OVERSCAN;
    artW = CW * cover; artH = CH * cover;
    if (boundMobileWorlds) {
      // Keep the SVG viewBox and both animated paths in their authored coordinates.
      // The two trails never overlap. Bound each to its stroke, round cap and blur.
      const trail = L.smear.parts;
      trail.clips = trail.bounds.map(([x, y, w, h], i) => {
        const bleed = (i === 0 ? 23 : 45) * cover + Math.max(1, cover) * (i === 0 ? 24 : 56) + 2;
        return `rect(${Math.floor(y * cover - bleed)}px, ${Math.ceil((x + w) * cover + bleed)}px, ${Math.ceil((y + h) * cover + bleed)}px, ${Math.floor(x * cover - bleed)}px)`;
      });
      // The image boxes are in master artwork pixels. Preserve filter bleed in CSS pixels.
      for (const layer of Object.values(L)) {
        if (!layer.swordPaintBox) continue;
        const [x, y, w, h] = layer.swordPaintBox;
        const rect = `rect(${Math.floor(y * cover) - 12}px, ${Math.ceil((x + w) * cover) + 12}px, ${Math.ceil((y + h) * cover) + 12}px, ${Math.floor(x * cover) - 12}px)`;
        S(layer.inner, "clip", rect);
        S(layer.el, "clip", rect);
      }
    }
    maxShift = Math.max(0, (artW - vw) / 2);
    narrow = clamp(1.8 - vw / vh);           // 0 on landscape desktop → 1 on portrait phones
    const padding = getComputedStyle(stage);
    const [top, right, bottom, left] = ["Top", "Right", "Bottom", "Left"]
      .map(side => parseFloat(padding["scrollPadding" + side]) || 0);
    const safe = [left, top, vw - right, vh - bottom];
    swordShots = [swordBounds.draw, swordBounds.strike].map(bounds => fitSwordShot(bounds, safe));
    if (mobileArtwork) {
      const [left, right] = ICON_ROW;
      mobileIconScale = clamp((vw / artW - .032) / (right - left), .1, 1);
      L.icons.inner.style.transformOrigin = `${(left + right) * 50}% top`;
      L.icons.inner.style.transform = `scale(${mobileIconScale})`;
    }
    for (const w of [world, worldB]) if (w) { w.style.width = artW + "px"; w.style.height = artH + "px"; }
    if (mist) mist.resize(vw, vh);
    sizeParticles();
    sizeScrollbar();
    return true;
  }

  // Fit the action in stage pixels, with the entire character set moving as one plane.
  // The temple retains its cover projection so the pullback never exposes the master art's edges.
  function fitSwordShot([left, top, right, bottom], [x0, y0, x1, y1]) {
    const scale = Math.min(1, (x1 - x0) / ((right - left) * artW / CW),
      (y1 - y0) / ((bottom - top) * artH / CH));
    const k = scale * artW / CW;
    const x = clamp((x0 + x1) / 2 - (left + right - CW) * k / 2,
      x0 - (left - CW / 2) * k, x1 - (right - CW / 2) * k);
    const y = clamp(vh * lerp(.5, .58, narrow), y0 - (top - CH / 2) * k, y1 - (bottom - CH / 2) * k);
    return { scale, x, y };
  }

  const swordBounds = (() => {
    const getPathBox = path => {
      const { x, y, width, height } = path.getBBox();
      return [x, y, width, height];
    };
    const assets = (...keys) => keys.map(key => ASSETS[key].box);
    const envelope = (boxes, pad) => [
      Math.min(...boxes.map(([x]) => x)) - pad,
      Math.min(...boxes.map(([, y]) => y)) - pad,
      Math.max(...boxes.map(([x, , w]) => x + w)) + pad,
      Math.max(...boxes.map(([, y, , h]) => y + h)) + pad,
    ];
    const { paths, arcPaths } = L.smear.parts;
    if (boundMobileWorlds) L.smear.parts.bounds = [getPathBox(paths[0]), getPathBox(arcPaths[0])];
    const draw = [
      ...assets("char_25_samurai_greg", "s7_04_katana_blade", "s7_14_slash_frame_04", "s7_15_slash_frame_05"),
      getPathBox(paths[0]), [TIP[0], TIP[1], 0, 0],
    ];
    return {
      draw: envelope(draw, 66), // traveling gleam, draw trail and pose settle
      strike: envelope([
        ...draw, ...assets("s7_11_slash_frame_01", "s7_12_slash_frame_02", "s7_13_slash_frame_03"),
        getPathBox(arcPaths[0]), ASSETS.s7_03_sword_slash.box,
      ], 80), // strike glow, painted slash's entrance offset and follow-through
    };
  })();

  // =====================================================================================================
  // Camera – one continuous move across all chapters, so crossfading environments never jump.
  // x / y are fractions of the art, z extra zoom; each layer scales them by its depth.
  // =====================================================================================================
  function camera(t) {
    if (reduceMotion) return { x: 0, y: 0, z: 0 };
    const w1 = ease(clamp(t / 4));                               // S1–S4: slow push-in, tilting toward the sky
    let x = lerp(0, 0.022, w1), y = lerp(-0.01, 0.034, w1), z = 0.07 * w1;
    const back = er(t, 3.95, 4.5);                               // pull back as the crossroads opens
    x = lerp(x, 0, back); y = lerp(y, 0, back); z = lerp(z, 0, back);
    z += 0.035 * er(t, 4.4, 5.0) * (1 - er(t, 5.0, 5.4));
    const quest = er(t, 5.3, 6.2) * 0.11 * (1 - 0.6 * narrow);  // walk toward the Golden Résumé
    z += quest; y += 0.15 * quest;
    return { x, y, z };
  }

  function place(id, cam, { dx = 0, dy = 0, ds = 0, o = 1, f = "" } = {}) {
    const r = L[id]; if (!r) return;
    const d = r.depth;
    const x = cam.x * d * artW + dx * artW, y = cam.y * d * artH + dy * artH, s = 1 + cam.z * d + ds;
    const offset = `${x.toFixed(2)}px, ${y.toFixed(2)}px`;
    if (boundMobileWorlds && r.set === "w6") {
      r.planeX = x; r.planeY = y; r.planeScale = s;
    }
    if (clippingWorlds && r.set !== 'char' && o > .001) {
      const worldScale = setScales[r.set];
      const center = clipCameraX + worldScale * x, centerY = clipCameraY + worldScale * y, scale = worldScale * s;
      boundPlane(r.el, center, centerY, scale);
      if (id !== 'icons' && !r.windEl && r.inner.classList.contains('anim')) boundPlane(r.inner, center, centerY, scale, r.inner.classList.contains('drift'));
    }
    S(r.el, "transform", `${budget ? `translate(${offset})` : `translate3d(${offset}, 0)`} scale(${s.toFixed(5)})`);
    if (r.artwork) {
      r.artwork.x = Number(x.toFixed(2));
      r.artwork.y = Number(y.toFixed(2));
      r.artwork.scale = Number(s.toFixed(5));
      r.artwork.opacity = o <= 0.001 ? 0 : Number(o.toFixed(3));
    }
    S(r.el, "opacity", o.toFixed(3));
    S(r.el, "filter", f);
    const hidden = o <= 0.001;
    if (budget && r.el._s.visibility !== (hidden ? "hidden" : "visible")) {
      r.el.toggleAttribute("data-sg-layer-hidden", hidden);
    }
    S(r.el, "visibility", hidden ? "hidden" : "visible");
  }

  // =====================================================================================================
  const chapters = [...root.querySelectorAll(".chapter")].map((el, i) => {
    const { numeral, title, accent, start: a, end: b } = CHAPTERS[i];
    return {
      el, content: el.firstElementChild, trigger: el.querySelector('[data-sg="read-story"]'),
      title, numeral, accent, a, b, on: false, reading: false, enteredAt: 0,
    };
  });
  // Match the opacity entrance in parallax.css. Keep the scrollport closed
  // until the panel is painted at its resting position.
  const panelEntranceMs = 260;
  const updatePanelFocus = ({ content }, enabled = true) => {
    const overflows = enabled && content.scrollHeight > content.clientHeight + 1;
    content.classList.toggle("scrollable", overflows);
    if (overflows) content.tabIndex = 0;
    else content.removeAttribute("tabindex");
  };
  const refreshPanelFocus = () => {
    if (!destroyed) chapters.filter(c => c.reading).forEach(c => updatePanelFocus(c));
  };
  document.fonts.ready.then(refreshPanelFocus);
  listen(document.fonts, "loadingdone", refreshPanelFocus);
  let analyticsNavigation;
  const nav = createNavigation(root, {
    chapters,
    isActive: () => !destroyed && active && visible && intersecting,
    reducedMotion: () => reduceMotion,
    canReleaseForward: () => completed || !swordRequested,
    onDestination(stop, method, from) {
      options.onDestination?.(stop);
      analyticsNavigation = method ? options.onNavigationRequested?.(method, from) : null;
    },
    onEscape: () => mobileArtwork ? options.onExit?.() : options.onEnterGame?.(),
  });
  cleanup.push(nav.destroy);
  const initialProgress = STOPS[options.initialStop] ?? 0;
  if (initialProgress) {
    nav.setProgress(initialProgress);
    options.onDestination?.(nav.stop);
  }

  const reader = $("story-dialog"), readerScroll = $("story-scroll"), closeReader = $("close-story");
  const readerPrevious = $("story-previous"), readerNext = $("story-next"), readerProgress = $("story-progress");
  const readerSegments = [...reader.querySelectorAll(".story-progress-meter i")];
  const articles = [...readerScroll.querySelectorAll("[data-story-chapter]")].map(article => {
    const heading = article.querySelector("h2");
    heading.id = `${gradientId}-story-${article.dataset.storyChapter}`;
    return { article, heading };
  });
  let readerIndex = null, pendingReaderFocus = null, lastReadIndex = null, lastReadScroll = 0;
  const setReaderStep = (button, destination) => {
    button.setAttribute("aria-disabled", String(!destination));
    button.querySelector(".story-nav-title").textContent = destination?.title ?? "";
  };
  function showReaderChapter(index) {
    if (readerIndex !== null) articles[readerIndex].article.hidden = true;
    readerIndex = index;
    const { article, heading } = articles[index];
    article.hidden = false;
    reader.setAttribute("aria-labelledby", heading.id);
    readerScroll.setAttribute("aria-labelledby", heading.id);
    reader.style.setProperty("--chapter-accent", chapters[index].accent);
    readerProgress.textContent = `${chapters[index].numeral} of ${chapters.at(-1).numeral}`;
    readerSegments.forEach((segment, i) => {
      segment.toggleAttribute("data-past", i < index);
      segment.toggleAttribute("data-current", i === index);
    });
    setReaderStep(readerPrevious, chapters[index - 1]);
    setReaderStep(readerNext, chapters[index + 1]);
    if (reader.open) {
      heading.focus({ preventScroll: true });
      readerScroll.scrollTop = 0;
      options.onChapterRead?.(index + 1);
    }
  }
  function closeStory(restoreFocus = true) {
    if (!reader.open) return;
    const chapter = chapters[nav.targetChapter];
    lastReadIndex = readerIndex;
    lastReadScroll = readerScroll.scrollTop;
    reader.close();
    articles[readerIndex].article.hidden = true;
    readerIndex = null;
    if (!restoreFocus) return;
    if (chapter.reading) chapter.trigger.focus({ preventScroll: true });
    else {
      root.focus({ preventScroll: true });
      pendingReaderFocus = nav.transitioning || chapter.on ? chapter : null;
    }
  }
  chapters.forEach((chapter, index) => listen(chapter.trigger, "click", () => {
    if (reader.open || !chapter.reading) return;
    showReaderChapter(index);
    reader.showModal();
    options.onChapterRead?.(index + 1);
    readerScroll.scrollTop = index === lastReadIndex ? lastReadScroll : 0;
  }));
  listen(closeReader, "click", () => closeStory());
  listen(reader, "cancel", event => { event.preventDefault(); closeStory(); });
  const stepReader = (button, step) => listen(button, "click", () => {
    if (nav.transitioning || button.getAttribute("aria-disabled") === "true" || !step()) return;
    readerPrevious.setAttribute("aria-disabled", "true");
    readerNext.setAttribute("aria-disabled", "true");
  });
  stepReader(readerPrevious, () => nav.previous("previous"));
  stepReader(readerNext, () => nav.next("next"));
  cleanup.push(() => closeStory(false));

  const skillItems = [...root.querySelectorAll(".skills li")];
  const rail = $("rail"), previous = $("previous"), next = $("next"), label = $("chapter-label"), guide = $("chapter-guide");
  guide.id = `${gradientId}-guide`;
  $("chapter-nav").setAttribute("aria-describedby", guide.id);
  const railBtns = chapters.map(({ title }, i) => {
    const button = document.createElement("button");
    const span = document.createElement("span");
    button.type = "button";
    button.setAttribute("aria-label", title);
    span.textContent = title;
    button.append(span);
    rail.append(button);
    listen(button, "click", () => nav.goTo(i + 1, "chapter_rail"));
    return button;
  });
  listen(previous, "click", () => {
    if (!nav.transitioning && nav.visibleChapter >= 0) nav.previous("previous");
  });
  listen(next, "click", () => {
    if (!nav.transitioning && nav.visibleChapter < chapters.length - 1) nav.next("next");
  });

  const hero = $("hero"), debug = $("debug");
  const progress = $("progress");
  const progressBar = options.progressBar ?? progress.firstElementChild;
  if (options.progressBar) progress.remove();
  const flash = $("flash"), veil = $("veil"), burst = $("burst"), cutGlow = $("cutGlow"), scene = $("scene"), finale = $("finale");
  const enterBtn = $("enter"), replayBtn = $("replay"), drawSword = $("draw-sword");
  const swordAction = $("sword-cta");
  const cancelSword = $("cancel-sword"), chapterNav = $("chapter-nav");
  function setSwordActionAvailable(available) {
    if (drawSword.disabled !== available) return;
    if (!available && document.activeElement === drawSword) root.focus({ preventScroll: true });
    drawSword.disabled = swordAction.inert = !available;
  }
  listen(drawSword, "click", () => {
    if (drawSword.disabled || nav.transitioning || nav.stop !== STOPS.length - 1 || swordRequested) return;
    root.scrollIntoView({ block: "start", behavior: "instant" });
    swordRequested = true;
    options.onSwordDraw?.();
    focusFinale = true;
    root.focus({ preventScroll: true });
    setSwordActionAvailable(false);
  });
  listen(cancelSword, "click", cancelSwordSequence);
  listen(root, "keydown", event => {
    if (event.key === "Escape" && cancelSwordSequence()) event.preventDefault();
  });
  listen($("resume"), "click", event => options.onViewResume?.(event));
  if (options.integrated) {
    listen($("full-story"), "click", () => options.onReadFullStory?.());
  } else {
    $("full-story").remove();
  }
  if (!options.integrated) {
    const play = document.createElement("button");
    play.className = "sg-skip"; play.type = "button"; play.textContent = "Play Game";
    listen(play, "click", () => options.onEnterGame?.());
    root.appendChild(play);
  }
  listen(enterBtn, "click", event => options.onEnterGame?.(event, "cinematic_finale"));
  listen(replayBtn, "click", () => {
    replayStory();
    root.focus({ preventScroll: true });
  });
  if (import.meta.env.DEV && options.debug) debug.style.display = "block";

  // The desktop progress track previews the selected position and commits a chapter on release.
  const scrollbar = $("scrollbar"), thumb = scrollbar.firstElementChild, BAR_INSET = 10, BAR_SEQ = 0.1;
  let barTravel = 0, barDrag = null;
  const sizeScrollbar = () => { barTravel = Math.max(1, scrollbar.clientHeight - 2 * BAR_INSET - thumb.offsetHeight); };
  const scrub = y => { barDrag.p = clamp((y - barDrag.top - BAR_INSET - barDrag.grab) / barTravel); };
  listen(scrollbar, "pointerdown", e => {
    if (e.button !== 0) return;
    e.preventDefault();
    const r = thumb.getBoundingClientRect();
    barDrag = { top: scrollbar.getBoundingClientRect().top, grab: e.clientY >= r.top && e.clientY <= r.bottom ? e.clientY - r.top : thumb.offsetHeight / 2 };
    scrollbar.setPointerCapture(e.pointerId);
    scrollbar.classList.add("drag");
    scrub(e.clientY);
  });
  listen(scrollbar, "pointermove", e => { if (barDrag) scrub(e.clientY); });
  const endDrag = () => { barDrag = null; scrollbar.classList.remove("drag"); };
  listen(scrollbar, "pointerup", e => {
    if (!barDrag) return;
    scrub(e.clientY);
    nav.goTo(nearestStop(clamp(barDrag.p / (1 - BAR_SEQ)) * STOPS.at(-1)), "progress_bar");
    endDrag();
  });
  listen(scrollbar, "lostpointercapture", endDrag);
  listen(scrollbar, "pointercancel", endDrag);

  // =====================================================================================================
  // Katana sequence – plays on its own clock once the visitor scrolls past SEQ_AT, rewinds below SEQ_BACK.
  // =====================================================================================================
  const SEQ_AT = 6.3, SEQ_BACK = 6.22, SEQ_DUR = 3.4, STRIKE_AT = 0.49;
  const REFLECTION_START = 0.12, BLADE_EXTENDED = 0.27, REFLECTION_TIP = 0.40, INK_START = 0.51;
  const drawCueAt = Math.max(REFLECTION_START, REFLECTION_TIP - (options.drawSwordDuration ?? 0) / SEQ_DUR);
  let seq = 0, seqDir = 0, drawArmed = true, drawActive = false;
  let swordRequested = false, focusFinale = false, focusSwordAction = false;

  function cancelSwordSequence() {
    if (cancelSword.hidden) return false;
    swordRequested = focusFinale = false;
    focusSwordAction = true;
    nav.release();
    root.focus({ preventScroll: true });
    stopDrawCue();
    return true;
  }

  function stopDrawCue() {
    if (!drawActive) return;
    drawActive = false;
    options.onDrawSwordEnd?.();
  }

  function replayStory() {
    stopDrawCue();
    drawArmed = true;
    nav.setProgress(0);
    analyticsNavigation = null;
    options.onDestination?.(0);
    options.onReplay?.();
    seq = 0; seqDir = -1; completed = false;
    swordRequested = focusFinale = focusSwordAction = false;
  }

  const TEMPLE_AT = 4.9, RESUME_GLOW_AT = 5.2, RESUME_LIT_GLOW = 0.5;
  let resumeRevealed = false;
  // the half of the world on the far side of the cut is a lightweight clone of the temple + character sets
  let worldB = null, syncPairs = [], imgPairs = [];
  let splitLookup = null;
  const cutPose = { angle: 0, x: 0, y: 0 };
  function buildWorldB() {
    splitLookup = new Map();
    worldB = document.createElement("div");
    worldB.dataset.sg = "worldB"; worldB.className = "world";
    worldB.style.width = artW + "px"; worldB.style.height = artH + "px";
    for (const set of ["w6", "char"]) {
      // The split starts after the strike trail has faded. Only the final pose and ink
      // remain visible through both directions of this interval. Avoid cloning hidden
      // poses, cloak canvases and SVG effects (and assigning their image sources).
      const visibleCharacter = boundMobileWorlds && set === "char";
      const original = setEls[set];
      const c = original.cloneNode(!visibleCharacter);
      if (visibleCharacter) {
        for (const layer of original.children) {
          if (layer.style.visibility !== "hidden") c.appendChild(layer.cloneNode(true));
        }
      }
      c.querySelectorAll('[data-sg-artwork]').forEach(n => n.remove());
      c.removeAttribute("data-sg");
      c.querySelectorAll("[data-sg], [id]").forEach(n => { n.removeAttribute("data-sg"); n.removeAttribute("id"); });
      worldB.appendChild(c);
      const a = [original, ...original.querySelectorAll("*:not([data-sg-artwork])")].filter(node =>
        !visibleCharacter || node.closest(".layer")?.style.visibility !== "hidden");
      const b = [c, ...c.querySelectorAll("*")];
      a.forEach((n, i) => {
        splitLookup.set(n, b[i]);
        if (n.nodeName === "IMG" && n.previousElementSibling?.hasAttribute("data-sg-artwork")) b[i].style.display = "";
        if (n.nodeName === "IMG" && n.closest('[data-sg="set-w6"]')) b[i].style.display = "";
      });
      a.forEach((n, i) => (n.nodeName === "IMG" ? imgPairs : syncPairs).push([n, b[i]]));
    }
    world.after(worldB);
  }

  // =====================================================================================================
  // Frame
  // =====================================================================================================
  let lastFrame = 0, lastT = 0, flashT = 0, nextIdleFlash = 0, lastStrike = -Infinity, shakeT = 0;
  // layers placed by the story code below rather than by the generic camera pass
  const MANAGED = new Set(["mountains", "nyc", "nycLights", "fogValley", "fog1", "icons", "storm", "demon",
    "shade1", "lanternGlow", "s6resume", "s6glow", "shade6", "greg", "shadow", "swing1", "swing2", "swing3", "swing4", "swing5",
    "slashGlow", "slash", "blade", "smear"]);
  const windIds = order.filter(id => L[id].wind);
  let prevT = 0, scrollWind = 0, windTravel = 0, fogClock = 0;
  const vignetteEl = $("vignette"), particlesEl = $("particles");
  const setVisible = {};
  // Source and stage geometry already computed by the camera. Reuse those values without forcing layout reads.
  let clippingWorlds = false, clipCameraX = 0, clipCameraY = 0;
  function boundPlane(element, projectedCenterX, projectedCenterY, scale, drift = false) {
    // Include the largest retained CSS drift (under 2% of art width), half-pixel rounding, scene shake and filter edges.
    // Snap the projection outward so tiny changes in the idle camera do not continually invalidate clip styles.
    const guardX = 16 / scale + (drift ? artW * .025 : 0);
    const guardY = 16 / scale + (drift ? artH * .01 : 0);
    const left = Math.floor((artW / 2 + (-vw / 2 - projectedCenterX) / scale - guardX) / 8) * 8;
    const right = Math.ceil((artW / 2 + (vw / 2 - projectedCenterX) / scale + guardX) / 8) * 8;
    const stageTop = artH / 2 + (-vh / 2 - projectedCenterY) / scale;
    const paddedTop = Math.floor((stageTop - guardY) / 8) * 8;
    // A negative source top can make WebKit allocate the whole layer. Keep the visible area, drift and live shake inside the source before clamping.
    const visibleTop = stageTop - (drift ? artH * .01 : 0);
    const top = visibleTop * scale >= 2 + 14 * shakeT ? Math.max(0, paddedTop) : paddedTop;
    const bottom = Math.ceil((artH / 2 + (vh / 2 - projectedCenterY) / scale + guardY) / 8) * 8;
    S(element, 'clip', `rect(${top}px, ${right}px, ${bottom}px, ${left}px)`);
  }
  function clearWorldBounds() {
    for (const set of worldSets) S(setEls[set], 'clip', '');
    for (const id of order) {
      const record = L[id];
      if (record.set !== 'char') { S(record.el, 'clip', ''); S(record.inner, 'clip', ''); }
    }
    clippingWorlds = false;
  }
  function setWorldBounds(cameraX, cameraY, splitting) {
    // Each moving half receives its own viewport clip during the split.
    // Size the opening environment from the first rendered frame, including reverse and replay.
    const apply = boundMobileWorlds && !splitting;
    if (!apply && clippingWorlds) clearWorldBounds();
    clippingWorlds = apply;
    clipCameraX = cameraX; clipCameraY = cameraY;
    if (apply) for (const set of worldSets) {
      if (setVisible[set]) boundPlane(setEls[set], cameraX, cameraY, setScales[set]);
    }
  }
  const worldSets = ["w1", "w5", "w6"];
  const sets = [...worldSets, "char"];
  const setScales = {};
  const prepareArtwork = t => !mobileArtwork || mobileArtwork.prepare(t, lastT, nav.transitioning ? nav.target : undefined);
  let lastSettledStop;
  let lastNavigationChapter;
  const SCROLL_STRIKES = [3.0, 3.22, 3.45];

  function frame(time) {
    // ResizeObserver runs after rAF. Reallocate backing stores only in the frame
    // that also redraws them and updates the camera, never between painted frames.
    let layoutChanged = false;
    if (viewportDirty || pixelRatio !== (devicePixelRatio || 1)) {
      viewportDirty = false;
      const previousWidth = vw;
      if ((layoutChanged = layout())) {
        // The next required image can delay painting. Drop stale geometry as soon as the viewport changes.
        if (clippingWorlds) clearWorldBounds();
        endDrag();
        if (!mobileArtwork || vw !== previousWidth) nav.release();
      }
    }
    const elapsedMs = lastFrame ? time - lastFrame || 16 : 16;
    lastFrame = time;
    const dt = Math.min(100, elapsedMs) / 1000;
    // Commit a position only after its required artwork is ready.
    if (mobileArtwork && !readyDone) {
      if (!mobileArtwork.prepare(initialProgress, initialProgress)) return;
      finishLoading();
    }
    const cut = nav.play?.cut;
    if (nav.target < SEQ_BACK) {
      stopDrawCue();
      swordRequested = focusFinale = false;
    }
    const positionReady = nav.update(time, prepareArtwork);
    // A cold destination can still need time to decode. Its navigation clock
    // stays at the gate while the fully prepared outgoing picture keeps moving.
    if (!positionReady && (profile !== "low" || !nav.transitioning || nav.current !== lastT)) return;
    const t = nav.current;
    if (cut && positionReady) {
      prevT = lastT = t;
      if (t < SEQ_BACK) seq = 0;
    }

    // ---- scroll-driven wind: clouds and fog travel with the story; scrolling faster blows harder ----
    const vel = dt > 0 ? (t - prevT) / dt : 0;  prevT = t;          // story units / s
    scrollWind = lerp(scrollWind, clamp(Math.abs(vel) / 1.5), 1 - Math.exp(-dt * 4));
    windTravel += Math.abs(vel) * dt * 0.6;                         // gusts push the sky on a little further


    // ---- katana sequence clock ----
    const previousSeq = seq;
    if (t >= SEQ_AT && swordRequested) seqDir = 1;
    else if (t < SEQ_BACK || !swordRequested) seqDir = -1;
    if (reduceMotion) seq = seqDir > 0 ? 1 : 0;
    // Keep the authored sequence on elapsed time while it is running. Ambient
    // simulation stays capped after a slow frame, but the audio clock does not slow down.
    else seq = clamp(seq + (seqDir > 0 ? 1 : -2) * elapsedMs / (1000 * SEQ_DUR));
    const glintP = bump(range(seq, 0.0, 0.12));                  // light catches the hilt
    const drawP  = easeOut(range(seq, 0.08, 0.16));              // idle → raised pose, under a flash
    const smearP = range(seq, 0.07, 0.25);                       // the tip's path, scabbard → overhead
    const bladeP = ease(range(seq, REFLECTION_START, BLADE_EXTENDED)); // blade slides out of the guard
    const shineP = range(seq, BLADE_EXTENDED, REFLECTION_TIP);         // tip → guard → tip
    const windP  = ease(range(seq, REFLECTION_TIP, 0.47));                 // pulls back into the wind-up (frame 04 → 05)
    const strikeP = range(seq, STRIKE_AT, 0.56);                 // the cut, frame 05 → 01
    const slashP = easeOut(range(seq, INK_START, 0.61));        // ink follows the blade
    const splitP = ease(range(seq, 0.64, 0.9));
    const finP   = range(seq, 0.86, 0.97);
    if (seq > 0.53 && seq < 0.58 && seqDir > 0) shakeT = 1;

    const ready = er(t, 6.0, SEQ_AT);                           // anticipation, scrubbed by scroll
    const cam = camera(t);
    const idle = reduceMotion ? 0 : Math.sin(time / 4200) * 0.0025 + Math.sin(time / 9100) * 0.0015;
    const camI = { x: cam.x + (reduceMotion ? 0 : Math.sin(time / 7300) * 0.0012), y: cam.y, z: cam.z + idle + 0.02 * ready + 0.03 * drawP };

    // narrow screens can't show the whole canvas: follow Greg, swing left to the Scene 3 icons, then the résumé
    const toIcons = er(t, 1.75, 2.1) * (1 - er(t, 2.85, 3.15));
    let focus = lerp(FOCUS_X, FOCUS_X_QUEST, er(t, 4.95, 5.6));
    const portrait = clamp((1.1 - vw / vh) / .45);
    const demonFocus = er(t, 2.98, 3.65) * (1 - er(t, 3.82, 4.44));
    if (options.integrated && !mobileArtwork && vw / vh < 1) {
      // Reframe the phone crop between focal subjects without changing the desktop camera.
      const opening = 1 - er(t, 0.08, 0.58);
      const waterfall = er(t, 0.14, 0.55) * (1 - er(t, 0.58, 1.32));
      focus = lerp(focus, 0.51, opening);
      focus = lerp(focus, 0.35, waterfall);
      focus = lerp(focus, 0.33, demonFocus);
    }
    if (mobileArtwork && portrait > 0) {
      const crossroads = er(t, 3.95, 4.56) * (1 - er(t, 4.85, 5.32));
      focus = lerp(focus, .49, demonFocus * portrait);
      focus = lerp(focus, .51, crossroads * portrait);
    }
    const cGreg = 0.5 - (0.5 - focus) * narrow;                  // centre of the frame, as a fraction of the art
    // the icon row spans ICON_ROW of the art: frame it whole if it fits, otherwise follow the icon being lit
    const vf = vw / artW, [r0, r1] = ICON_ROW;
    const cIcons = mobileIconScale < 1 ? (r0 + r1) / 2 : vf >= (r1 - r0) + 0.04
      ? clamp(cGreg, r1 + 0.02 - vf / 2, r0 - 0.02 + vf / 2)
      : lerp(r0 + vf / 2 - 0.02, r1 - vf / 2 + 0.02, ease(range(t, 2.0, 2.72)));
    const baseX = clamp(artW * (0.5 - lerp(cGreg, cIcons, toIcons)), -maxShift, maxShift);
    // ...and drop the frame a little so the icon row clears the top edge
    const baseY = toIcons * narrow * Math.max(0, (artH - vh) / 2) * 0.6;

    // Reframe before the reflection starts, then widen through the wind-up for the ink stroke.
    const framing = reduceMotion ? 0 : er(seq, 0, REFLECTION_START);
    const widen = er(seq, REFLECTION_TIP, INK_START);
    const [drawShot, strikeShot] = swordShots;
    const foregroundScale = lerp(1, lerp(drawShot.scale, strikeShot.scale, widen), framing);
    const foregroundX = framing * (lerp(drawShot.x, strikeShot.x, widen) - vw / 2 - baseX);
    const foregroundY = framing * (lerp(drawShot.y, strikeShot.y, widen) - vh / 2 - baseY);
    const foregroundCam = { x: camI.x * (1 - framing), y: camI.y * (1 - framing), z: camI.z * (1 - framing) };
    S(setEls.char, "transform", framing ? `translate3d(${foregroundX.toFixed(2)}px, ${foregroundY.toFixed(2)}px, 0) scale(${foregroundScale.toFixed(5)})` : "");

    // ---- story weights ----
    const toNYC  = er(t, 0.7, 1.35);                          // mountains → skyline emerges through the fog
    const cityOn = range(t, 1.1, 1.75);                       // windows switch on across the skyline
    const iconsOut = er(t, 2.85, 3.05);
    const storm  = er(t, 2.8, 3.25) * (1 - er(t, 4.0, 4.4));
    const demon  = er(t, 3.05, 3.7);
    const toW5   = er(t, 3.9, 4.45);
    const toW6   = er(t, TEMPLE_AT, 5.45);
    const glow   = er(t, RESUME_GLOW_AT, 6.15);
    if (t <= TEMPLE_AT) resumeRevealed = false;
    const revealResume = !resumeRevealed && glow >= RESUME_LIT_GLOW;
    if (revealResume) resumeRevealed = true;

    // ---- sets ----
    S(setEls.w1, "opacity", (1 - toW5).toFixed(3));
    S(setEls.w5, "opacity", (toW5 * (1 - toW6)).toFixed(3));
    S(setEls.w6, "opacity", toW6.toFixed(3));
    S(setEls.w1, "visibility", toW5 >= 1 ? "hidden" : "visible");
    S(setEls.w5, "visibility", toW5 <= 0 || toW6 >= 1 ? "hidden" : "visible");
    S(setEls.w6, "visibility", toW6 <= 0 ? "hidden" : "visible");
    // a hidden world is taken out of rendering entirely: its fog animations would otherwise keep dozens of
    // full-screen GPU layers alive, and on large screens the compositor starts dropping tiles (flicker)
    for (const set of sets) {
      setVisible[set] = setEls[set].style.visibility !== "hidden";
      S(setEls[set], "display", setVisible[set] ? "" : "none");
    }
    setScales.w1 = Number((1 + 0.05 * toW5).toFixed(4));
    setScales.w5 = Number((1 + 0.06 * (1 - toW5)).toFixed(4));
    setScales.w6 = Number((1 + 0.06 * (1 - toW6)).toFixed(4));
    for (const set of worldSets) S(setEls[set], "transform", `scale(${setScales[set]})`);
    if (boundMobileWorlds) setWorldBounds(baseX, baseY, splitP > 0);

    for (const id of order) {
      if (setVisible[L[id].set] && !MANAGED.has(id)) place(id, camI, { o: L[id].o ?? 1 });
    }

    // ---- lightning ----
    if (flash && toW5 < 1 && !reduceMotion && time - lastStrike >= 400) {
      const crossed = SCROLL_STRIKES.some(s => (lastT < s && t >= s) || (lastT > s && t <= s));
      if (crossed || (storm > 0.6 && time > nextIdleFlash)) {
        flashT = crossed ? 1 : 0.5 + random() * 0.5;
        lastStrike = time;
        nextIdleFlash = time + 2400 + random() * 4500;
      }
    }
    flashT *= Math.exp(-dt * 9);
    const fl = flashT > 0.02 ? flashT : 0;

    // ---- S1–S4 world ----
    if (toW5 < 1) {
      place("mountains", camI, { dy: toNYC * .03, o: 1 - toNYC });
      place("nyc", camI, { dy: (1 - toNYC) * .06, o: toNYC });
      // the city's windows switch on one by one, then go on and off independently; they dim under the storm
      const nycO = toNYC * (1 - storm * 0.55);
      place("nycLights", camI, { dy: (1 - toNYC) * .06, o: nycO * Math.min(1, cityOn * 8) });
      if (nycO > 0.001) cityLights(time, cityOn);
      // fog swells while the skyline appears, then settles
      const fogSwell = bump(range(t, 0.55, 1.45));
      place("fogValley", camI, { o: 1, dy: -fogSwell * 0.008, ds: fogSwell * 0.02 });
      place("fog1", camI, { o: 1 - fogSwell * 0.25, dx: -fogSwell * 0.01 });

      techIcons(t, camI, iconsOut, time);

      place("storm", camI, { o: storm });
      // demon: dark silhouette in the storm, lightning reveals him, then the full figure
      const demonLight = 0.25 + 0.90 * demon + fl * 0.9 * storm;
      place("demon", camI, {
        // Bring the eyes into the portrait crop alongside Greg using the existing storm layer.
        dx: (1 - demon) * -0.01 + (mobileArtwork ? .13 * portrait * demonFocus : 0),
        dy: (1 - demon) * .04 + (mobileArtwork ? .07 * (1 - portrait) * demonFocus : 0),
        ds: (1 - demon) * .04,
        o: clamp(storm * 1.2) * clamp(0.25 + demon + fl * .5),
        f: storm > 0 && !mobileArtwork ? `brightness(${demonLight.toFixed(2)}) blur(${((1 - demon) * 5).toFixed(1)}px)` : ""
      });
      // storm darkens the land with one overlay (much cheaper than filtering every layer)
      place("shade1", camI, { o: storm * 0.32 * (1 - fl * 0.6) });
      // lantern flame: organic flicker, harder in the wind
      const gust = noise(time / 260, 1) * (0.25 + storm * 0.35);
      place("lanternGlow", camI, { o: reduceMotion ? 0.9 : clamp(0.62 + 0.38 * noise(time / 140, 2) - gust * 0.3) });
    }
    if (!reduceMotion) for (const id of windIds) {
      const r = L[id];
      if (!setVisible[r.set] || r.el.style.visibility === "hidden") continue;
      let off = r.wind * (t + windTravel);
      off = ((off + 1) % 2 + 2) % 2 - 1;                             // mirrored pattern repeats every 2 widths
      if (r.artwork) r.artwork.wind = Number((off * 100).toFixed(3)) / 100;
      S(r.windEl, "transform", `translate3d(${(off * 100).toFixed(3)}%, 0, 0)`);
    }
    if (flash) S(flash, "opacity", (fl * storm).toFixed(3));
    lastT = t;

    // fog banks roll in over the S4 → S5 change ("the darkness begins to lift") and again into the temple,
    // the worlds swap behind them; in between, mist lies low and drifts, tinted by each world's light
    const roll = Math.max(bump(range(t, 3.8, 4.62)), 0.8 * bump(range(t, 4.82, 5.5)));
    if (mist) {
      const lie = toW5 * (1 - toW6) * 0.7 + toW6 * 0.6 * (1 - clamp(seq * 2.5));
      const mix3 = (a, b, x) => a.map((v, i) => lerp(v, b[i], x));
      const lit = mix3(mix3([0.62, 0.62, 0.68], [1.0, 0.87, 0.80], toW5), [1.0, 0.85, 0.62], toW6);
      const dark = mix3(mix3([0.20, 0.20, 0.26], [0.50, 0.40, 0.44], toW5), [0.45, 0.32, 0.24], toW6);
      fogClock += dt * (1 + ready * 2.5 + scrollWind * 2);          // the air stirs before the draw
      mist.render(reduceMotion ? 0 : fogClock, clamp(lie + roll * 1.1), roll, (t + windTravel) * 0.3, lit, dark);
    } else S(veil, "opacity", (0.55 * roll).toFixed(3));

    // ---- S6–S7: golden résumé ----
    if (toW6 > 0) {
      const pulse = reduceMotion ? 1 : 0.9 + 0.1 * Math.sin(time / 700);
      place("s6resume", camI, { f: `brightness(${(0.85 + glow * 0.35).toFixed(3)})` });
      place("s6glow", camI, { o: (0.35 + 0.65 * glow) * pulse });
      if (resumeLight) {
        S(resumeLight, "opacity", ((0.15 + 0.75 * glow) * pulse * (1 - drawP * 0.4)).toFixed(3));
        S(resumeLight, "transform", `translate(-50%, -50%) scale(${(0.7 + 0.5 * glow).toFixed(3)})`);
      }
      // the temple falls slightly darker so the résumé reads as the main light source
      place("shade6", camI, { o: glow * 0.16 + ready * 0.12 });
    }

    character(t, foregroundCam, time, storm, ready, { glintP, drawP, smearP, bladeP, shineP, windP, strikeP, slashP, seq, dt,
      accent: framing * clamp((.8 - foregroundScale) / .5) });
    if (!mobileArtwork && setVisible.w6 && seq > 0 && !worldB) {
      buildWorldB();
      S(worldB, "display", "none");
    }
    split(splitP, finP, time, dt);
    drawArtwork?.(vw, vh, artW, artH, baseX, baseY, pixelRatio, reduceMotion, splitP,
      setVisible, setScales, cutPose, splitLookup, world.style.opacity !== "0");

    // ---- hero, captions, progress ----
    const heroO = 1 - range(t, 0.06, 0.32);
    S(hero, "opacity", heroO.toFixed(3));
    S(hero, "transform", `translateY(${(-range(t, 0, 0.4) * 40).toFixed(1)}px)`);
    const active = nav.chapter;
    chapters.forEach((c, i) => {
      const on = t >= c.a && (i === chapters.length - 1 ? !swordRequested && splitP < .05 : t < c.b);
      if (on !== c.on) {
        if (on) {
          c.enteredAt = time;
          c.content.scrollTop = 0;
        } else {
          if (c.el.contains(document.activeElement)) root.focus({ preventScroll: true });
        }
        c.on = on;
        c.el.classList.toggle("on", on);
        c.el.setAttribute("aria-hidden", String(!on));
        c.el.inert = !on;
      }
      const reading = on && !nav.transitioning &&
        (time - c.enteredAt >= panelEntranceMs || reduceMotion || root.classList.contains("sg-deterministic"));
      if (reading !== c.reading) {
        c.reading = reading;
        c.el.classList.toggle("reading", reading);
        updatePanelFocus(c, reading);
      } else if (reading && layoutChanged) {
        updatePanelFocus(c);
      }
    });
    if (reader.open && !nav.transitioning) {
      if (!chapters[active].on) closeStory();
      else if (readerIndex !== active) showReaderChapter(active);
    }
    if (pendingReaderFocus && (pendingReaderFocus.reading || document.activeElement !== root || pendingReaderFocus !== chapters[nav.targetChapter])) {
      if (pendingReaderFocus.reading && document.activeElement === root) pendingReaderFocus.trigger.focus({ preventScroll: true });
      pendingReaderFocus = null;
    }
    setSwordActionAvailable(chapters.at(-1).reading && nav.stop === STOPS.length - 1 &&
      !swordRequested && seq === 0 && !reader.open);
    const swordPlaying = !reduceMotion && swordRequested && seq < .96;
    if (cancelSword.hidden === swordPlaying) {
      root.classList.toggle("sg-sword-playing", swordPlaying);
      chapterNav.inert = rail.inert = scrollbar.inert = swordPlaying;
      if (!swordPlaying && document.activeElement === cancelSword) root.focus({ preventScroll: true });
      cancelSword.hidden = !swordPlaying;
    }
    if (focusSwordAction && (!drawSword.disabled || nav.target < SEQ_BACK)) {
      focusSwordAction = false;
      if (!drawSword.disabled && document.activeElement === root) drawSword.focus({ preventScroll: true });
    }
    const navigationChapter = nav.visibleChapter;
    if (lastNavigationChapter !== navigationChapter) {
      lastNavigationChapter = navigationChapter;
      railBtns.forEach((button, i) => {
        button.classList.toggle("on", i === navigationChapter);
        button.classList.toggle("done", i < navigationChapter);
        if (i === navigationChapter) button.setAttribute("aria-current", "step");
        else button.removeAttribute("aria-current");
      });
      const chapter = chapters[navigationChapter];
      label.textContent = chapter ? `${chapter.numeral} · ${chapter.title}` : "Prologue";
      previous.setAttribute("aria-disabled", String(!chapter));
      next.setAttribute("aria-disabled", String(navigationChapter === chapters.length - 1));
    }
    guide.toggleAttribute("hidden", t >= chapters[0].a);
    const uiOut = 1 - clamp(splitP * 3);
    if (!options.progressBar) S(progress, "opacity", uiOut.toFixed(3));
    S(progressBar, "transform", `scaleX(${clamp(t / SEQ_AT).toFixed(4)})`);
    S(scrollbar, "opacity", swordPlaying ? "0" : uiOut.toFixed(3));
    S(scrollbar, "pointerEvents", uiOut < 0.05 ? "none" : "");
    const barP = barDrag ? barDrag.p : clamp(t / STOPS.at(-1)) * (1 - BAR_SEQ) + seq * BAR_SEQ;
    S(thumb, "transform", `translateY(${(barP * barTravel).toFixed(1)}px)`);

    if (import.meta.env.DEV && debug.style.display === "block") debug.textContent = `t=${t.toFixed(2)} storm=${storm.toFixed(2)} w5=${toW5.toFixed(2)} w6=${toW6.toFixed(2)} glow=${glow.toFixed(2)} ready=${ready.toFixed(2)} seq=${seq.toFixed(2)}`;

    drawParticles(time, t, storm, toW6, ready, seq);
    options.onProgress?.(t, active);
    if (destroyed) return;
    if (lastChapter !== active) { lastChapter = active; options.onChapterChange?.(active); }
    if (destroyed) return;
    if (!nav.transitioning && lastSettledStop !== nav.stop) {
      lastSettledStop = nav.stop;
      options.onSettled?.(nav.stop, analyticsNavigation);
      analyticsNavigation = null;
    }
    if (loop.running && revealResume) options.onResumeReveal?.();
    if (loop.running) {
      if (seq < REFLECTION_START) drawArmed = true;
      if (reduceMotion || seqDir < 0 || seq >= REFLECTION_TIP || nav.target < SEQ_BACK) stopDrawCue();
      else if (drawArmed && previousSeq <= drawCueAt && seq > drawCueAt) {
        drawArmed = false;
        drawActive = true;
        options.onDrawSwordStart?.((REFLECTION_TIP - seq) * SEQ_DUR);
      }
    }
    if (loop.running && !reduceMotion && seqDir > 0 && previousSeq < STRIKE_AT && seq >= STRIKE_AT) {
      options.onKatanaStrike?.();
    }
    if (seq >= .97 && !completed) { completed = true; options.onComplete?.(); }
    if (seq < .97) completed = false;

    function split(p, fin, time, dt) {
      shakeT *= Math.exp(-dt * 7);
      const sh = reduceMotion ? 0 : shakeT * lerp(14, 5, framing);
      const sx = sh * (noise(time / 25, 5) - .5) * 2, sy = sh * (noise(time / 25, 9) - .5) * 2;
      S(scene, "transform", sh > 0.2 ? `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0)` : "");
      const base = `translate(-50%, -50%) translate(${baseX.toFixed(1)}px, ${baseY.toFixed(1)}px)`;
      const splitFinished = boundMobileWorlds && p >= 1;
      if (boundMobileWorlds) S(world, "display", splitFinished ? "none" : "");
      if (p <= 0 || splitFinished) {
        if (boundMobileWorlds) S(world, "clip", "");
        S(world, "transform", base); S(world, "clipPath", "none"); S(world, "opacity", splitFinished ? "0" : "1");
        if (worldB && mobileArtwork) {
          worldB.remove();
          worldB = splitLookup = null;
          syncPairs = [];
          imgPairs = [];
        } else if (worldB) S(worldB, "display", "none");
        if (cutGlow) S(cutGlow, "opacity", "0");
      } else {
        if (!worldB) buildWorldB();
        S(worldB, "display", "block");
        for (const [a, b] of syncPairs) if (b.style.cssText !== a.style.cssText) b.style.cssText = a.style.cssText;
        for (const [a, b] of imgPairs) if (a.src && b.src !== a.src) b.src = a.src;      // late-streamed layers
        // the cut line in world-local px, extended far beyond the frame, and its normal
        const kx = artW / CW, ky = artH / CH;
        const [P0, P1] = CUT.map(([x, y]) => [
          artW / 2 + (x * kx - artW / 2) * foregroundScale + foregroundX,
          artH / 2 + (y * ky - artH / 2) * foregroundScale + foregroundY,
        ]);
        const d = [P1[0] - P0[0], P1[1] - P0[1]], len = Math.hypot(d[0], d[1]);
        const u = [d[0] / len, d[1] / len], n = [-u[1], u[0]];           // n points down-right of the cut
        const BIG = 1e4, far = (P, k) => [P[0] + u[0] * k, P[1] + u[1] * k];
        const A0 = far(P0, -BIG), A1 = far(P0, BIG);
        const poly = s => `polygon(${[A0, A1, [A1[0] + n[0] * s * BIG, A1[1] + n[1] * s * BIG], [A0[0] + n[0] * s * BIG, A0[1] + n[1] * s * BIG]].map(q => `${q[0].toFixed(1)}px ${q[1].toFixed(1)}px`).join(",")})`;
        const gap = p * Math.hypot(vw, vh) * 0.9;
        cutPose.angle = Number((p * 2.5).toFixed(2));
        cutPose.x = Number((n[0] * gap).toFixed(1));
        cutPose.y = Number((n[1] * gap).toFixed(1));
        if (boundMobileWorlds) {
          clipSplitHalf(world, -1);
          clipSplitHalf(worldB, 1);
        } else {
          S(world, "clipPath", poly(-1));
          S(worldB, "clipPath", poly(1));
        }

        // Map the padded stage corners back into this half's untransformed art coordinates.
        // Intersect with the authored cut line before giving WebKit a mask to rasterize.
        function clipSplitHalf(half, side) {
          const angle = -side * cutPose.angle * Math.PI / 180;
          const cos = Math.cos(angle), sin = Math.sin(angle);
          const hx = vw / 2 + 18, hy = vh / 2 + 18;
          const corners = [[-hx, -hy], [hx, -hy], [hx, hy], [-hx, hy]].map(([x, y]) => {
            const dx = x - baseX - side * cutPose.x, dy = y - baseY - side * cutPose.y;
            return [artW / 2 + cos * dx - sin * dy, artH / 2 + sin * dx + cos * dy];
          });
          const vertices = [];
          const distance = ([x, y]) => side * ((x - P0[0]) * n[0] + (y - P0[1]) * n[1]);
          let previous = corners[3], before = distance(previous);
          for (const point of corners) {
            const after = distance(point);
            if ((before >= 0) !== (after >= 0)) {
              const fraction = before / (before - after);
              vertices.push([lerp(previous[0], point[0], fraction), lerp(previous[1], point[1], fraction)]);
            }
            if (after >= 0) vertices.push(point);
            previous = point; before = after;
          }
          S(half, "display", vertices.length >= 3 ? "block" : "none");
          if (vertices.length < 3) return;
          const xs = vertices.map(point => point[0]), ys = vertices.map(point => point[1]);
          const halfClip = `rect(${Math.floor(Math.min(...ys))}px, ${Math.ceil(Math.max(...xs))}px, ${Math.ceil(Math.max(...ys))}px, ${Math.floor(Math.min(...xs))}px)`;
          S(half, "clip", halfClip);
          if (profile === "low") {
            // The temple set has identity geometry at the cut. Its backing can use
            // the same padded bounds as its parent without changing the diagonal mask.
            if (side < 0) S(setEls.w6, "clip", halfClip);
            else splitLookup.get(setEls.w6).style.clip = halfClip;
          }
          // Both temple sets use scale 1 at the sword stop. Bound their actual raster planes
          // independently, because the two halves expose different portions of the panorama.
          const left = Math.min(...xs), top = Math.min(...ys);
          const right = Math.max(...xs), bottom = Math.max(...ys);
          for (const id of order) {
            const layer = L[id];
            if (layer.set !== "w6" || !layer.planeScale) continue;
            const scale = layer.planeScale;
            const cx = artW / 2 + layer.planeX, cy = artH / 2 + layer.planeY;
            const padX = 16 / scale + artW * .025, padY = 16 / scale + artH * .01;
            const x0 = Math.floor((artW / 2 + (left - cx) / scale - padX) / 8) * 8;
            const y0 = Math.floor((artH / 2 + (top - cy) / scale - padY) / 8) * 8;
            const x1 = Math.ceil((artW / 2 + (right - cx) / scale + padX) / 8) * 8;
            const y1 = Math.ceil((artH / 2 + (bottom - cy) / scale + padY) / 8) * 8;
            // As in the Mastery crop, avoid expanding a backing past its source edge
            // when the complete visible region is already safely inside the source.
            const visibleTop = artH / 2 + (top - cy) / scale - artH * .01;
            const clipTop = visibleTop * scale >= 2 ? Math.max(0, y0) : y0;
            const rect = `rect(${clipTop}px, ${x1}px, ${y1}px, ${x0}px)`;
            const el = side < 0 ? layer.el : splitLookup.get(layer.el);
            const inner = side < 0 ? layer.inner : splitLookup.get(layer.inner);
            if (side > 0) {
              // The clone's inline styles are synchronized from the original on each split frame.
              el.style.clip = rect;
              if (inner.classList.contains("anim") && !layer.windEl) inner.style.clip = rect;
            } else {
              S(el, "clip", rect);
              if (inner.classList.contains("anim") && !layer.windEl) S(inner, "clip", rect);
            }
          }
          S(half, "clipPath", poly(side));
        }
        S(world, "transform", `${base} translate(${(-n[0] * gap).toFixed(1)}px, ${(-n[1] * gap).toFixed(1)}px) rotate(${(-p * 2.5).toFixed(2)}deg)`);
        S(worldB, "transform", `${base} translate(${(n[0] * gap).toFixed(1)}px, ${(n[1] * gap).toFixed(1)}px) rotate(${(p * 2.5).toFixed(2)}deg)`);
        // glowing seam along the cut, in screen space
        if (cutGlow) {
          const cx = vw / 2 + baseX - artW / 2, cy = vh / 2 + baseY - artH / 2;
          const ang = Math.atan2(u[1], u[0]);
          S(cutGlow, "transform", `translate(${(cx + P0[0] - u[0] * vw * 1.5).toFixed(1)}px, ${(cy + P0[1] - u[1] * vw * 1.5).toFixed(1)}px) rotate(${ang.toFixed(4)}rad) scaleY(${(1 + p * 6).toFixed(2)})`);
          S(cutGlow, "opacity", clamp(1 - range(p, 0.15, 0.6)).toFixed(3));
        }
        const fade = (1 - range(p, 0.75, 1)).toFixed(3);
        S(world, "opacity", fade); S(worldB, "opacity", fade);
      }
      // overlays bow out as the world separates
      const ov = (1 - clamp(p * 2.5)).toFixed(3);
      S(vignetteEl, "opacity", ov); S(particlesEl, "opacity", ov);
      const live = fin > 0.4;
      if (finale.classList.contains("live") !== live) {
        if (!live && finale.contains(document.activeElement)) root.focus({ preventScroll: true });
        finale.classList.toggle("live", live);
        finale.setAttribute("aria-hidden", String(!live));
        finale.inert = !live;
      }
      S(finale, "pointerEvents", fin > 0.9 ? "auto" : "none");
      S(scene, "pointerEvents", fin > 0.9 ? "none" : "");
      if (fin > .9 && focusFinale) {
        focusFinale = false;
        if (document.activeElement === root) enterBtn.focus({ preventScroll: true });
      }
    }
  }

  // ---------- NYC skyline: each window has its own schedule, so lights switch on and off across the city ----------
  const hash01 = (a, b) => {
    let x = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35);
    x ^= x >>> 15; x = Math.imul(x, 0x2c1b3c6d); x ^= x >>> 12;
    return (x >>> 0) / 4294967296;
  };
  const CITY_WINDOWS = NYC_LIGHTS.windows.map((w, i) => ({
    base: 0.55 + 0.45 * hash01(i, -1),
    reveal: 0.92 * hash01(i, -2),                // story point (0–1 of cityOn) where it first switches on
    period: 5 + 20 * hash01(i, -3),              // seconds between chances to switch
    phase: hash01(i, -4),
    onP: hash01(i, -5) < 0.15 ? 0.45 : 0.86,     // a few rooms are mostly dark
    flicker: hash01(i, -6) < 0.04                 // and a few have a failing tube
  }));
  const cityNext = new Float32Array(CITY_WINDOWS.length);
  function cityLights(time, cityOn) {
    const r = L.nycLights.parts, atlas = r.atlas;
    if (!atlas.complete || !atlas.naturalWidth) return;
    const s = time / 1000, wins = NYC_LIGHTS.windows;
    let changed = !r.drawn;
    CITY_WINDOWS.forEach((w, i) => {
      let a = w.base * clamp((cityOn - w.reveal) / 0.05);
      if (!reduceMotion && a > 0) {
        const u = s / w.period + w.phase, k = Math.floor(u);
        const on = hash01(i, k) < w.onP ? 1 : 0, was = hash01(i, k - 1) < w.onP ? 1 : 0;
        let lit = lerp(was, on, clamp((u - k) * w.period / 0.18));     // a switch, not a fade
        if (w.flicker && noise(s / 4 + i * 7.3, 3) > 0.55) lit *= noise(s * 14, i) > 0.45 ? 1 : 0.2;
        a *= lit;
      }
      cityNext[i] = a;
      if (Math.abs(a - r.alpha[i]) > 0.01) changed = true;
    });
    if (!changed) return;
    const { ctx, box } = r;
    const paint = r.paint;
    if (paint && r.drawn) {
      for (const region of paint.regions) region.dirty = false;
      for (let i = 0; i < wins.length; i++) {
        if (cityNext[i] !== r.alpha[i]) paint.byWindow[i].dirty = true;
      }
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      for (const region of paint.regions) if (region.dirty) {
        ctx.clearRect(region.left, region.top, region.right - region.left, region.bottom - region.top);
      }
      ctx.restore();
    } else {
      ctx.clearRect(0, 0, box[2], box[3]);
      if (paint) for (const region of paint.regions) region.dirty = true;
    }
    for (let i = 0; i < wins.length; i++) {
      if (paint && !paint.byWindow[i].dirty) continue;
      const a = r.alpha[i] = cityNext[i];
      if (a < 0.005) continue;
      const [x, y, w, h, ax, ay] = wins[i];
      ctx.globalAlpha = a;
      ctx.drawImage(atlas, ax, ay, w, h, x - box[0], y - box[1], w, h);
    }
    r.drawn = true;
  }

  // ---------- Scene 3: each discipline lights up in turn – beam rises from the city, node ignites, label ----------
  function techIcons(t, cam, out, time) {
    const g = L.icons;
    const any = t > 1.85 && out < 1;
    // the icon row is painted at the very top of the canvas, inside the overscan crop; float it lower in the sky
    place("icons", cam, { o: any ? 1 - out : 0, dy: 0.07 + 0.03 * narrow + .13 * (1 - mobileIconScale) });
    if (!any) return;
    g.parts.forEach((p, i) => {
      const s0 = 2.0 + i * 0.14;
      const line = ease(range(t, s0, s0 + 0.13));
      const icon = range(t, s0 + 0.09, s0 + 0.2);
      const label = ease(range(t, s0 + 0.13, s0 + 0.24));
      const ign = bump(range(icon, 0, 0.7));                     // brief over-bright flash as the node ignites
      // lines and their glow grow upward from the skyline to the node
      const clip = `inset(${((1 - line) * 100).toFixed(2)}% 0 0 0)`;
      S(p.line, "clipPath", clip); S(p.beam, "clipPath", clip);
      S(p.line, "opacity", line > 0 ? "1" : "0"); S(p.beam, "opacity", (line * (0.6 + 0.4 * easeOut(icon))).toFixed(3));
      const e = easeOut(icon);
      const breathe = reduceMotion ? 1 : 0.92 + 0.08 * Math.sin(time / 1300 + i * 1.3);
      S(p.icon, "opacity", e.toFixed(3));
      S(p.icon, "transform", `translateY(${((1 - e) * 0.6).toFixed(3)}%) scale(${(0.985 + 0.015 * e).toFixed(4)})`);
      S(p.icon, "filter", ign > 0.01 ? `brightness(${(1 + ign * 1.2).toFixed(3)}) drop-shadow(0 0 ${(ign * 8).toFixed(1)}px rgba(255,200,140,.9))` : "");
      S(p.halo, "opacity", clamp(e * (1 + ign * 0.6) * breathe, 0, 1.6).toFixed(3));
      S(p.label, "opacity", label.toFixed(3));
      S(p.label, "transform", `translateY(${((1 - label) * 0.4).toFixed(3)}%)`);
      if (skillItems[i]) skillItems[i].classList.toggle("lit", icon > 0.3);
    });
  }

  // ---------- Samurai Greg: breathing, cloak in the wind, anticipation, katana draw, slash ----------
  let cloakPhase = 0, cloakWind = 0.12;
  function character(t, cam, time, storm, ready, k) {
    const { glintP, drawP, smearP, bladeP, shineP, windP, strikeP, slashP, seq, accent } = k;
    const g = L.greg.parts;
    // wind: calm → storm → anticipation, plus gusts from fast scrolling
    const wind = clamp(0.12 + storm * 0.8 + ready * 0.9 + scrollWind * 0.35);
    const breath = reduceMotion ? 0 : Math.sin(time / 1650);
    place("greg", cam, { o: 1 - drawP, dy: ready * 0.003, ds: -ready * 0.004 });
    place("shadow", cam, { o: 1 - drawP });
    S(L.greg.inner, "transformOrigin", "60% 95%");
    S(L.greg.inner, "transform", `scaleY(${(1 + breath * 0.0035 - ready * 0.006).toFixed(5)})`);
    if (drawP < 1) {
      cloakWind = lerp(cloakWind, wind, 1 - Math.exp(-k.dt * 2));
      if (!reduceMotion) cloakPhase = (cloakPhase + k.dt * (2.1 + cloakWind * 1.4)) % (20 * Math.PI);
      const amp = reduceMotion ? 0 : (28 + 24 * cloakWind) * (0.85 + 0.15 * Math.sin(cloakPhase * 0.7));
      if (g.fallback.style.display !== "none" && g.cloth) g.cloth.render(cloakPhase, amp, time);
      if (g.gl) {
        g.gl.resize(artW / CW, 1 + cam.z);
        g.gl.render(cloakPhase, amp);
      }
    }

    // glint on the hilt, then the draw: pose arrives with a small settle (overshoot) and motion blur
    const { hilt, blade: gleam } = L.glint.parts;
    S(hilt, "transform", `translate(-50%, -50%) scale(${(glintP * 1.4).toFixed(3)}) rotate(${(glintP * 45).toFixed(1)}deg)`);
    S(hilt, "opacity", glintP.toFixed(3));
    const settle = drawP < 1 ? (1 - drawP) : 0;
    // the swing: pose P runs 4 (raised) → 5 (wind-up), then the strike 5 → 4 → 3 → 2 → 1 (follow-through).
    // Between two painted frames the upper one is fully in before the lower one leaves, so the silhouette never
    // thins (the cloak's rule); at speed the overlap reads as a smear frame.
    const strike = ease(strikeP);
    const P = strikeP > 0 ? 5 - 4 * strike : 4 + windP;
    const lo = Math.min(4, Math.floor(P)), w = P - lo;            // between frame lo (upper) and lo + 1 (lower)
    const sstep = (a, b, x) => { const v = range(x, a, b); return v * v * (3 - 2 * v); };
    const frameO = i => i === lo ? sstep(0.1, 0.55, 1 - w) : i === lo + 1 ? 1 - sstep(0.45, 0.9, 1 - w) : 0;
    const speed = bump(strikeP);
    const recoil = bump(range(seq, 0.555, 0.66));                // follow-through: the body carries on, then settles
    for (let i = 1; i <= 5; i++) place("swing" + i, cam, { o: frameO(i) * drawP,
      dx: settle * 0.012 - recoil * 0.004, dy: settle * 0.01 + recoil * 0.002, ds: settle * 0.02,
      f: settle > 0.02 ? `blur(${(settle * 6).toFixed(1)}px) brightness(${(1 + settle * 0.6).toFixed(2)})`
        : speed > 0.2 ? `blur(${(speed * 1.6).toFixed(1)}px) brightness(${(1 + speed * 0.15).toFixed(2)})` : "" });

    // the tip's path: a tapering streak of light from the scabbard up and over into the raised guard
    const sm = L.smear.parts, head = easeOut(smearP), tail = clamp(head - 0.42 - smearP * 0.3);
    const segLen = Math.max(0, head - tail) * sm.len;
    const drawO = smearP > 0 && smearP < 1 ? 1 - range(smearP, 0.65, 1) : 0;
    sm.paths.forEach(p => { S(p, "strokeDasharray", `${segLen.toFixed(1)} ${sm.len.toFixed(0)}`); S(p, "strokeDashoffset", (-tail * sm.len).toFixed(1)); });
    // the strike's trail: the arc of light the tip cuts over his head, drawn just behind the blade, then fading
    const aHead = strike, aTail = strikeP < 1 ? clamp(aHead - 0.5) : lerp(0.5, 1, easeOut(range(seq, 0.56, 0.63)));
    const arcO = strikeP > 0 ? 1 - range(seq, 0.575, 0.635) : 0;
    const arcLen = Math.max(0, aHead - aTail) * sm.arcLen;
    sm.arcPaths.forEach(p => { S(p, "strokeDasharray", `${arcLen.toFixed(1)} ${sm.arcLen.toFixed(0)}`); S(p, "strokeDashoffset", (-aTail * sm.arcLen).toFixed(1)); });
    if (boundMobileWorlds) {
      const clip = sm.clips[arcO > 0 ? 1 : 0];
      S(sm.draw, "display", drawO > 0 ? "" : "none");
      S(sm.arc, "display", arcO > 0 ? "" : "none");
      S(sm.draw.ownerSVGElement, "clip", clip);
      S(L.smear.inner, "clip", clip);
      S(L.smear.el, "clip", clip);
    }
    S(sm.draw, "opacity", drawO.toFixed(3)); S(sm.arc, "opacity", arcO.toFixed(3));
    S(sm.arcPaths[1], "strokeWidth", accent ? (16 + 12 * accent).toFixed(1) : "");
    place("smear", cam, { o: drawO > 0 || arcO > 0 ? 1 : 0 });

    // The leading edge reaches the tip as the blade extends. The gleam returns
    // to the guard, then makes a final pass to the tip before the wind-up.
    // It belongs to frame 04, so it leaves with it.
    place("blade", cam, { o: drawP > 0 ? frameO(4) : 0, dx: -recoil * 0.004,
      f: speed > 0.2 ? `blur(${(speed * 1.6).toFixed(1)}px)` : "" });
    const ux = TIP[0] - GUARD[0], uy = TIP[1] - GUARD[1], len = Math.hypot(ux, uy), nx = -uy / len * 60, ny = ux / len * 60;
    const at = f => [GUARD[0] + ux * f, GUARD[1] + uy * f];
    if (bladeP < 1) {
      const [ex, ey] = at(bladeP * 1.02);
      const q = [[GUARD[0] - ux * 0.05 + nx, GUARD[1] - uy * 0.05 + ny], [ex + nx, ey + ny], [ex - nx, ey - ny], [GUARD[0] - ux * 0.05 - nx, GUARD[1] - uy * 0.05 - ny]];
      S(L.blade.el, "clipPath", `polygon(${q.map(([x, y]) => `${(x / CW * 100).toFixed(2)}% ${(y / CH * 100).toFixed(2)}%`).join(",")})`);
    } else S(L.blade.el, "clipPath", "none");
    const leadF = bladeP < 1 ? bladeP : Math.abs(1 - 2 * shineP);
    const gleamO = bladeP > 0 && bladeP < 1 ? 1
      : bladeP === 1 ? (0.65 + 0.25 * bump(shineP)) * (1 - range(seq, REFLECTION_TIP, REFLECTION_TIP + 0.02)) : 0;
    const [gx, gy] = at(leadF);
    S(gleam, "left", pct(gx, CW)); S(gleam, "top", pct(gy, CH));
    S(gleam, "opacity", clamp(gleamO * (1 + .22 * accent)).toFixed(3));
    S(gleam, "transform", `translate(-50%, -50%) scale(${((0.5 + gleamO * 0.7) * (1 + .23 * accent)).toFixed(3)}) rotate(${(time / 8 % 90).toFixed(1)}deg)`);

    // blade shine: the glow breathes up as light runs along the katana, peaks at the strike
    // (the glow is painted around the raised pose, so it hands over to the strike's flash as the swing starts)
    const shine = drawP * (0.2 + 0.8 * bladeP) * (0.35 + 0.45 * bump(shineP) + 0.3 * windP) * (1 - sstep(0, 0.5, strikeP)) *
      (reduceMotion ? 1 : 0.92 + 0.08 * Math.sin(time / 90));
    place("slashGlow", cam, { o: shine });
    // ink slash sweeps upper-right → lower-left, following the blade down
    place("slash", cam, { dx: (1 - slashP) * 0.03, o: slashP > 0 ? 1 : 0 });
    S(L.slash.el, "clipPath", slashP >= 1 ? "none" : `polygon(100% 0, 100% ${(slashP * 220).toFixed(1)}%, ${(100 - slashP * 140).toFixed(1)}% 100%, ${(100 - slashP * 140).toFixed(1)}% 0)`);
    // white-gold burst on the draw and on the strike
    if (burst) S(burst, "opacity", clamp(bump(range(drawP, 0, 0.8)) * 0.55 + bump(range(slashP, 0.3, 1)) * 0.8 + glintP * 0.15).toFixed(3));
  }

  // =====================================================================================================
  // Particles: cherry petals (S1–S3), wind-blown in the storm, golden embers at the temple
  // =====================================================================================================
  const cv = $("particles");
  const ctx = cv.getContext("2d");
  let petals = [], embers = [], particlesPainted = false;
  const petalSprites = [];
  (function makeSprites() {
    for (const col of ["#f0b3c4", "#e79ab0", "#f7cfd9"]) {
      const c = document.createElement("canvas"); c.width = c.height = 32;
      const g = c.getContext("2d");
      g.translate(16, 16);
      const grd = g.createLinearGradient(-10, 0, 10, 0); grd.addColorStop(0, col); grd.addColorStop(1, "#fff1f4");
      g.fillStyle = grd;
      g.beginPath();                                        // a cherry petal with its notched tip
      g.moveTo(-11, 0); g.bezierCurveTo(-8, -9, 6, -9, 11, -2); g.lineTo(7, 0); g.lineTo(11, 2); g.bezierCurveTo(6, 9, -8, 9, -11, 0);
      g.fill();
      petalSprites.push(c);
    }
  })();
  function sizeParticles() {
    const dpr = budget ? Math.min(budget.particleScale, budget.canvasLimit / Math.max(vw, vh))
      : mobileArtwork ? 1 : Math.min(devicePixelRatio || 1, 2);
    const width = Math.round(vw * dpr), height = Math.round(vh * dpr);
    if (cv.width !== width) cv.width = width;
    if (cv.height !== height) cv.height = height;
    cv.style.width = vw + "px"; cv.style.height = vh + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = reduceMotion ? 0 : Math.round(clamp(vw / 42, 14, 40));
    petals = Array.from({ length: n }, () => newPetal(true));
    embers = Array.from({ length: reduceMotion ? 0 : Math.round(n * 0.8) }, () => newEmber(true));
  }
  function newPetal(anywhere) {
    const z = random();                                 // 0 far … 1 near the camera
    return {
      // most petals leave the cherry tree on the right
      x: anywhere ? random() * vw : vw * (0.5 + random() * 0.6),
      y: anywhere ? random() * vh : -30 - random() * vh * 0.2,
      z, s: 0.35 + z * 0.9, vx: -(0.25 + random() * 0.5) * (0.6 + z), vy: (0.28 + random() * 0.4) * (0.6 + z),
      a: random() * 6.28, va: (random() - .5) * 0.05, flip: random() * 6.28, vf: 0.02 + random() * 0.04,
      o: 0.45 + random() * 0.45, sprite: petalSprites[(random() * 3) | 0], ph: random() * 100
    };
  }
  function newEmber(anywhere) {
    return { x: vw * (0.25 + random() * 0.5), y: anywhere ? random() * vh : vh * (0.95 + random() * 0.2),
      r: 0.8 + random() * 2, v: 0.25 + random() * 0.5, ph: random() * 6.28, o: 0.35 + random() * 0.5 };
  }
  let lastPT = 0;
  function drawParticles(time, t, storm, temple, ready, seq) {
    const dt = Math.min(budget ? 100 : 48, time - lastPT || 16) / 16; lastPT = time;
    const petalAmt = 1 - er(t, 3.8, 4.2);
    const emberAmt = temple * (1 - clamp(seq * 3));
    const painting = (petalAmt > 0 && petals.length > 0) || (emberAmt > 0 && embers.length > 0);
    if (budget && !painting && !particlesPainted) return;
    ctx.clearRect(0, 0, vw, vh);
    particlesPainted = painting;
    if (petalAmt > 0) {
      // wind gusts: mostly calm, occasionally a breeze sweeps the petals sideways
      const gust = Math.pow(noise(time / 3000, 8), 3) * 2.2;
      const wind = 1 + storm * 2.6 + gust + scrollWind * 3;        // scrolling stirs the petals too
      for (const q of petals) {
        q.x += (q.vx * wind + Math.sin(time / 1100 + q.ph) * 0.3) * dt;
        q.y += (q.vy + Math.cos(time / 1500 + q.ph) * 0.12) * dt;
        q.a += q.va * dt * wind; q.flip += q.vf * dt * (1 + gust);
        if (q.y > vh + 30 || q.x < -40) Object.assign(q, newPetal(false));
        const sz = 13 * q.s;
        ctx.save();
        if (!mobileArtwork && q.z > 0.85) {
          // Bound the native blur to the rotated petal plus its filter bleed.
          const margin = sz + 12 / Math.min(1, devicePixelRatio || 1);
          ctx.beginPath();
          ctx.rect(q.x - margin, q.y - margin, 2 * margin, 2 * margin);
          ctx.clip();
        }
        ctx.translate(q.x, q.y); ctx.rotate(q.a); ctx.scale(1, Math.max(0.15, Math.abs(Math.sin(q.flip))));
        ctx.globalAlpha = q.o * (1 - storm * 0.5) * petalAmt * (q.z > 0.85 ? 0.7 : 1);
        if (q.z > 0.85) ctx.filter = "blur(1.5px)";          // nearest petals are slightly out of focus
        ctx.drawImage(q.sprite, -sz / 2, -sz / 2, sz, sz);
        ctx.restore();
      }
      ctx.filter = "none";
    }
    if (emberAmt > 0) {
      ctx.fillStyle = "#ffc874"; ctx.shadowColor = "#ffb347"; ctx.shadowBlur = 8;
      for (const q of embers) {
        q.y -= (q.v + ready * 0.6) * dt;
        q.x += Math.sin(time / 1100 + q.ph * 3) * 0.3 * dt;
        if (q.y < vh * 0.08) Object.assign(q, newEmber(false));
        const life = clamp((q.y - vh * 0.08) / (vh * 0.5));
        ctx.globalAlpha = q.o * emberAmt * life * (0.7 + 0.3 * Math.sin(time / 200 + q.ph));
        ctx.beginPath(); ctx.arc(q.x, q.y, q.r, 0, 6.283); ctx.fill();
      }
      ctx.shadowBlur = 0;
    }
    ctx.globalAlpha = 1;
  }

  const loop = createLoop(mobileArtwork ? time => {
    const moving = !readyDone || nav.transitioning || viewportDirty ||
      (swordRequested ? seq < 1 : seq > 0);
    if (cadence && !cadence.allows(time, moving ? budget.motionFps : budget.idleFps)) return;
    try { frame(time); }
    catch (error) {
      active = false;
      sync();
      options.onRendererError?.(error);
    }
  } : frame);
  function sync() {
    const running = !destroyed && active && visible && intersecting;
    root.classList.toggle("sg-paused", !running);
    nav.setActive(running);
    if (running) loop.resume();
    else {
      mobileArtwork?.suspend();
      loop.pause();
      stopDrawCue();
      if (cadence) { cadence.reset(); lastFrame = lastPT = 0; }
    }
    nav.release();
    options.onStageActive?.(!destroyed && active && intersecting);
  }
  const invalidateViewport = () => { viewportDirty = true; };
  const resize = new ResizeObserver(invalidateViewport);
  resize.observe(root); cleanup.push(() => resize.disconnect());
  listen(window, "resize", invalidateViewport);
  if (window.visualViewport) listen(window.visualViewport, "resize", invalidateViewport);
  listen(document, "fullscreenchange", invalidateViewport);
  const observer = new IntersectionObserver(entries => { intersecting = entries[0].isIntersecting; sync(); }, { threshold: 0 });
  observer.observe(root); cleanup.push(() => observer.disconnect());
  listen(document, "visibilitychange", () => { visible = !document.hidden; sync(); });
  const setReducedMotion = value => { motionOverride = value; reduceMotion = value ?? media.matches; root.classList.toggle("sg-reduced", reduceMotion); sizeParticles(); };
  listen(media, "change", () => setReducedMotion(motionOverride));
  layout(); setReducedMotion(options.reducedMotion);
  let api = {
    init() { sync(); },
    pause() { active = false; sync(); },
    resume() { active = true; root.classList.remove("sg-deterministic"); cadence?.reset(); lastFrame = 0; sync(); },
    goTo: nav.goTo,
    next: nav.next,
    previous: nav.previous,
    beginning: nav.beginning,
    final: nav.final,
    setProgress(t) { swordRequested = t >= SEQ_AT; nav.setProgress(t); },
    replay: replayStory,
    setReducedMotion,
    render(t, sq = 0, ms = 16000) {
      loop.pause(); stopDrawCue(); root.classList.add("sg-paused", "sg-deterministic");
      viewportDirty = true;
      nav.setProgress(t); prevT = t; seq = sq;
      swordRequested = t >= SEQ_AT && sq > 0;
      seqDir = swordRequested ? 1 : -1;
      lastFrame = ms; frame(ms); seq = sq; lastFrame = ms; frame(ms);
    },
    getState() { return { progress: nav.current, target: nav.target, chapter: nav.chapter, targetChapter: nav.targetChapter, transitioning: nav.transitioning, chapterProgress: nav.chapterProgress, sequence: seq, completed, reducedMotion: reduceMotion, running: loop.running, destroyed, ready: readyDone, loops: loop.running ? 1 : 0, navigation: nav.captureState }; },
    destroy() {
      if (destroyed) return;
      destroyed = true; loop.pause(); stopDrawCue(); cleanup.splice(0).forEach(fn => fn());
      timers.forEach(clearTimeout); timers.clear();
      mobileArtwork?.destroy();
      images.forEach(img => { img.onload = img.onerror = null; img.removeAttribute("src"); }); images.clear();
      contexts.forEach((objects, gl) => { objects.forEach(([type, object]) => gl[`delete${type}`](object)); gl.getExtension("WEBGL_lose_context")?.loseContext(); }); contexts.clear();
      root.querySelectorAll("canvas").forEach(canvas => { canvas.width = canvas.height = 0; });
      petalSprites.forEach(canvas => { canvas.width = canvas.height = 0; });
      root.replaceChildren(); root.classList.remove("loading", "sg-paused", "sg-reduced", "sg-deterministic", "sg-sword-playing");
    }
  };
  sync();
  // Stable facade survives a context restoration rebuild.
  return Object.fromEntries(Object.keys(api).map(key => [key, (...args) => api[key](...args)]));
}
