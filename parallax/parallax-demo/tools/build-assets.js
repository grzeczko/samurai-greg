// Builds the web assets for the parallax experience.
//
//   node tools/build-assets.js <srcDir> <fullresDir> <outDir>
//
// srcDir     2560×1099 layer exports (PNG/JPG, every file on the shared scene canvas)
// fullresDir 5033×2160 exports from the organised PSD (used for the Scene 3 icon slices)
// outDir     receives cropped .webp layers + js/manifest.js next to it
//
// Every layer is trimmed to its visible pixels and its box on the 2560×1099 canvas is written to the
// manifest, so the page only decodes and composites the pixels that exist (full-canvas PNGs cost ~11 MB
// of GPU memory each, most of it transparent).
const sharp = require("sharp");
const fs = require("fs");
const path = require("path");

const [srcDir, fullresDir, outDir] = process.argv.slice(2);
const W = 2560, H = 1099;
const manifestPath = path.join(outDir, "..", "js", "manifest.js");
const manifest = {};

const WEBP = { quality: 84, alphaQuality: 90, effort: 5, smartSubsample: true };
// s3_05 is replaced by the 15 independent slices below; the single S7 pose by the five swing frames (frame 04 is that pose)
const SKIP = new Set(["s3_05_tech_icons_lines", "s7_01_samurai_slash_pose"]);

async function trimAndWrite(id, rgba, { pad = 4, quality } = {}) {
  // rgba: raw W×H×4 buffer
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (rgba[(y * W + x) * 4 + 3] > 2) {
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  if (x1 < 0) { console.warn("empty", id); return; }
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad);
  x1 = Math.min(W - 1, x1 + pad); y1 = Math.min(H - 1, y1 + pad);
  const box = [x0, y0, x1 - x0 + 1, y1 - y0 + 1];
  const file = id + ".webp";
  await sharp(rgba, { raw: { width: W, height: H, channels: 4 } })
    .extract({ left: box[0], top: box[1], width: box[2], height: box[3] })
    .webp({ ...WEBP, ...(quality ? { quality } : {}) })
    .toFile(path.join(outDir, file));
  manifest[id] = { src: "assets/" + file, box };
}

async function load(file) {
  const { data } = await sharp(file).resize(W, H, { fit: "fill" }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return data;
}

// ---------- plain layers ----------
async function layers() {
  for (const f of fs.readdirSync(srcDir).filter(f => /\.(png|jpe?g)$/i.test(f)).sort()) {
    const id = path.parse(f).name;
    if (SKIP.has(id)) continue;
    if (/\.jpe?g$/i.test(f)) {        // opaque skies: no trim
      await sharp(path.join(srcDir, f)).resize(W, H, { fit: "fill" }).webp({ quality: 86, effort: 5 }).toFile(path.join(outDir, id + ".webp"));
      manifest[id] = { src: `assets/${id}.webp`, box: [0, 0, W, H] };
    } else {
      await trimAndWrite(id, await load(path.join(srcDir, f)));
    }
    process.stdout.write(".");
  }
}

// ---------- Scene 3: icons, labels and connecting lines as independent pieces ----------
// The approved artwork has five columns of white glyphs on one shared orange glow. Each pixel is split
// into a "glyph" share (bright, desaturated strokes) and a "glow" share, then cut into columns and rows
// with soft masks. All weights sum to 1, so with every piece lit (composited with plus-lighter) the
// result is identical to the original art. Per column: icon, label, line glyphs + top glow + line glow.
const smooth = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
async function techIcons() {
  const src = await load(path.join(fullresDir, "s3_05_tech_icons_lines.png"));
  const COL_CUTS = [519, 696, 843, 988], COL_FEATHER = 14;   // gaps between the five columns (2560 canvas)
  const between = (cuts, feather, k, last, v) =>
    (k === 0 ? 1 : smooth(cuts[k - 1] - feather, cuts[k - 1] + feather, v)) *
    (k === last ? 1 : 1 - smooth(cuts[k] - feather, cuts[k] + feather, v));
  const colW = (c, x) => between(COL_CUTS, COL_FEATHER, c, 4, x);
  const glyphRow = (b, y) => between([127, 176], 4, b, 2, y);         // icon | label | line (tight gaps)
  const glowRow = (b, y) => between([200], 40, b, 1, y);               // halo | line glow (soft)
  const glyphness = i => smooth(150, 205, Math.min(src[i], src[i + 1], src[i + 2])) * smooth(0.3, 0.65, src[i + 3] / 255);

  const NAMES = ["frontend", "backend", "cloud", "aiml", "enterprise"];
  const PIECES = [
    ["icon", (i, y) => glyphness(i) * glyphRow(0, y)],
    ["label", (i, y) => glyphness(i) * glyphRow(1, y)],
    ["line", (i, y) => glyphness(i) * glyphRow(2, y)],
    ["halo", (i, y) => (1 - glyphness(i)) * glowRow(0, y)],
    ["beam", (i, y) => (1 - glyphness(i)) * glowRow(1, y)]
  ];
  const out = Buffer.alloc(W * H * 4);
  for (let c = 0; c < 5; c++) for (const [part, weight] of PIECES) {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      out[i] = src[i]; out[i + 1] = src[i + 1]; out[i + 2] = src[i + 2];
      out[i + 3] = src[i + 3] ? Math.round(src[i + 3] * weight(i, y) * colW(c, x)) : 0;
    }
    await trimAndWrite(`s3_${part}_${c + 1}_${NAMES[c]}`, out, { pad: 2, quality: 90 });
    process.stdout.write("+");
  }
}

// ---------- NYC window lights: every window-sized highlight, with its own glow, packed into one atlas ----------
// NYC_LIGHTS.windows entries are [x, y, w, h, atlasX, atlasY]: each glow's box on the scene canvas and in the atlas.
const NYC_WINDOW_PAD = 7, NYC_ATLAS_GAP = 2, NYC_ATLAS_WIDTH = 512;
let nycWindows = [];
async function nycLights() {
  const src = await load(path.join(srcDir, "s2_07_nyc_skyline.png"));
  const mask = Buffer.alloc(W * H);
  for (let p = 0, i = 0; p < W * H; p++, i += 4) {
    const r = src[i], g = src[i + 1], b = src[i + 2], a = src[i + 3];
    const lum = 0.3 * r + 0.59 * g + 0.11 * b;
    mask[p] = a > 200 && lum > 140 && r - b > 65 && g - b > 25 && g > 110 ? Math.min(255, (lum - 120) * 3) : 0;
  }
  const cores = [];
  const seen = new Uint8Array(W * H), queue = new Uint32Array(W * H);
  for (let p = 0; p < mask.length; p++) {
    if (!mask[p] || seen[p]) continue;
    let head = 0, tail = 0, x0 = W, x1 = 0, y0 = H, y1 = 0;
    queue[tail++] = p; seen[p] = 1;
    while (head < tail) {
      const q = queue[head++], x = q % W, y = Math.floor(q / W);
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      for (const n of [x > 0 ? q - 1 : -1, x < W - 1 ? q + 1 : -1, y > 0 ? q - W : -1, y < H - 1 ? q + W : -1]) {
        if (n >= 0 && mask[n] && !seen[n]) { seen[n] = 1; queue[tail++] = n; }
      }
    }
    if (tail < 2 || tail > 120 || x1 - x0 >= 12 || y1 - y0 >= 15) continue;
    cores.push({ x0, y0, w: x1 - x0 + 1, h: y1 - y0 + 1, pixels: Array.from(queue.subarray(0, tail)) });
  }
  // shelf-pack one padded cell per window; the padding keeps each glow from reaching its neighbours
  let ax = 0, ay = 0, shelf = 0;
  for (const c of cores) {
    const cw = c.w + 2 * NYC_WINDOW_PAD, ch = c.h + 2 * NYC_WINDOW_PAD;
    if (ax + cw > NYC_ATLAS_WIDTH) { ax = 0; ay += shelf + NYC_ATLAS_GAP; shelf = 0; }
    Object.assign(c, { ax, ay, cw, ch });
    ax += cw + NYC_ATLAS_GAP; shelf = Math.max(shelf, ch);
  }
  const AW = NYC_ATLAS_WIDTH, AH = ay + shelf;
  const core = Buffer.alloc(AW * AH);
  for (const c of cores) for (const q of c.pixels) {
    const x = q % W - c.x0 + c.ax + NYC_WINDOW_PAD, y = Math.floor(q / W) - c.y0 + c.ay + NYC_WINDOW_PAD;
    core[y * AW + x] = mask[q];
  }
  // Keep the blur single-channel; indexing RGB output as grayscale displaces the halo.
  const halo = await sharp(core, { raw: { width: AW, height: AH, channels: 1 } }).blur(3).greyscale().raw().toBuffer();
  const out = Buffer.alloc(AW * AH * 4);
  for (let p = 0; p < AW * AH; p++) {
    const a = Math.min(255, Math.max(core[p], halo[p] * 1.6));
    if (!a) continue;
    out[p * 4] = 255; out[p * 4 + 1] = 206; out[p * 4 + 2] = 140; out[p * 4 + 3] = a;
  }
  await sharp(out, { raw: { width: AW, height: AH, channels: 4 } }).webp({ ...WEBP, quality: 90 })
    .toFile(path.join(outDir, "s2_nyc_windows.webp"));
  nycWindows = cores.map(c => [c.x0 - NYC_WINDOW_PAD, c.y0 - NYC_WINDOW_PAD, c.cw, c.ch, c.ax, c.ay]);
  process.stdout.write("*");
}

// ---------- Scene 7: lift the painted katana blade off swing frame 04 (the raised pose) so it can be drawn from the guard ----------
const BLADE = "875,282 970,256 1120,196 1270,152 1390,116";   // blade centre line, guard → tip (canvas px)
async function katana() {
  const src = await load(path.join(srcDir, "s7_14_slash_frame_04.png"));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><polyline points="${BLADE}" fill="none" stroke="#fff" stroke-width="42" stroke-linejoin="round" stroke-linecap="butt"/></svg>`;
  const mask = await sharp(Buffer.from(svg)).blur(1.2).extractChannel(3).raw().toBuffer();
  const pose = Buffer.from(src), blade = Buffer.from(src);
  for (let p = 0; p < W * H; p++) {
    const m = mask[p] / 255, a = src[p * 4 + 3];
    pose[p * 4 + 3] = Math.round(a * (1 - m));
    blade[p * 4 + 3] = Math.round(a * m);
  }
  await trimAndWrite("s7_14_slash_frame_04", pose);
  await trimAndWrite("s7_04_katana_blade", blade, { quality: 92 });
  process.stdout.write("/");
}

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  fs.mkdirSync(path.dirname(manifestPath), { recursive: true });
  await layers();
  await techIcons();
  await nycLights();
  await katana();
  const body = "// Generated by tools/build-assets.js: layer files and their boxes on the 2560×1099 scene canvas.\n" +
    "window.ASSET_CANVAS = [2560, 1099];\nwindow.ASSETS = " + JSON.stringify(manifest, null, 1) + ";\n" +
    "window.NYC_LIGHTS = " + JSON.stringify({ src: "assets/s2_nyc_windows.webp", windows: nycWindows }) + ";\n";
  fs.writeFileSync(manifestPath, body);
  console.log("\n" + Object.keys(manifest).length + " assets ->", manifestPath);
})();
