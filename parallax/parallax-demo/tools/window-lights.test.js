const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const sharp = require("sharp");

const root = path.join(__dirname, "..");
const context = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(root, "js/manifest.js"), "utf8"), context);
const { ASSETS: assets, NYC_LIGHTS: lights } = context.window;

test("NYC window atlas holds one lit, separate cell per skyline window", async () => {
  const [sx, sy, sw, sh] = assets.s2_07_nyc_skyline.box;
  const { data, info } = await sharp(path.join(root, lights.src)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  assert.ok(lights.windows.length > 100);
  const cells = [];
  for (const [x, y, w, h, ax, ay] of lights.windows) {
    assert.ok(x >= sx - 10 && y >= sy - 10 && x + w <= sx + sw + 10 && y + h <= sy + sh + 10,
      `Window at ${x}, ${y} lies outside the skyline`);
    assert.ok(ax >= 0 && ay >= 0 && ax + w <= info.width && ay + h <= info.height, `Atlas cell ${ax}, ${ay} is out of bounds`);
    for (const [bx, by, bw, bh] of cells) {
      assert.ok(ax >= bx + bw || bx >= ax + w || ay >= by + bh || by >= ay + h, `Atlas cell ${ax}, ${ay} overlaps another`);
    }
    cells.push([ax, ay, w, h]);
    let lit = 0;
    for (let py = ay; py < ay + h; py++) for (let px = ax; px < ax + w; px++) if (data[(py * info.width + px) * 4 + 3] > 10) lit++;
    assert.ok(lit > 0, `Atlas cell ${ax}, ${ay} is empty`);
  }
});
