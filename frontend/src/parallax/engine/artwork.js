import bandsByAsset from 'virtual:parallax-artwork-bands';

// Each run occupies one position between effects in the environment's paint order.
const artworkRuns = [
  ['sky', 'clouds', 'storm'],
  ['mountains', 'fogValley'],
  ['fog1', 'cliffs', 'fog2', 'midground'],
  ['fog3', 'hills', 'fog4', 'tree', 'fog5', 'foreground', 'lantern'],
  ['s5sky', 's5haze', 's5fogFar'],
  ['s5mtns', 's5fogMid', 's5path', 's5fogFront'],
  ['s6sky', 's6fogBack', 's6mtns', 's6fogMtn', 's6fogLine', 's6temple'],
];
const isolatedLayers = [
  's6fogTemple', 's6resume', 's6glow', 'slashGlow', 'swing5', 'swing4',
  'blade', 'swing3', 'swing2', 'swing1', 'slash',
];
const vertex = `
attribute vec2 corner;
uniform vec4 rect;
uniform vec2 viewport;
uniform vec2 pivot;
uniform vec4 pose;
uniform float mirror;
varying highp vec2 uv;
void main() {
  vec2 q = rect.xy + corner * rect.zw - pivot;
  vec2 p = (pivot + pose.zw + mat2(pose.x,pose.y,-pose.y,pose.x)*q) / viewport;
  gl_Position = vec4(p.x*2.-1., 1.-p.y*2., 0., 1.);
  uv = vec2(mix(corner.x, 1.-corner.x, mirror), corner.y);
}`;
const fragment = `
precision highp float;
uniform sampler2D art;
uniform float opacity;
varying highp vec2 uv;
void main() { gl_FragColor = texture2D(art, uv) * opacity; }`;

// CSS ease-in-out has cubic control points (.42,0), (.58,1).
function eased(x) {
  let lo = 0, hi = 1;
  for (let i = 0; i < 17; i++) {
    const s = (lo + hi) / 2, a = 1 - s;
    if (3 * a * a * s * .42 + 3 * a * s * s * .58 + s * s * s < x) lo = s;
    else hi = s;
  }
  const s = (lo + hi) / 2;
  return s * s * (3 - 2 * s);
}

export function createArtworkRenderer(layers, specs, assets, sceneWidth, sceneHeight, cleanup, setStyle) {
  const byId = new Map(artworkRuns.flat().map(id => {
    const spec = specs[layers[id].set].find(layer => layer.id === id);
    const rec = layers[id];
    const entry = { rec, bands: bandsByAsset[spec.a], box: assets[spec.a].box, drift: spec.drift, soft: !!spec.soft, wind: 0, mirrored: !!spec.wind };
    rec.artwork = entry;
    return [id, entry];
  }));
  // These paintings sit inside an effect or between incompatible effects.
  // A native-sized, immutable bitmap can inherit the exact original CSS transform,
  // filter and group opacity, including Greg's breathing beneath the live cloak.
  const isolatedImages = [layers.demon.img, layers.lake.img, layers.nyc.img, layers.village.inner.firstElementChild,
    layers.waterfall.img, layers.shadow.img, layers.greg.parts.body.firstElementChild];
  let runs = [], stills = [], originals = [];
  let canvas, gl, program, uniforms, limits, active = false, failed = false;
  let softenAtScale;
  let twinLookup, twins = [], cloneImages = [];
  let refreshSoft, quadBuffer, preparation;
  const ownedTextures = new Set();
  function deleteTexture(texture) {
    gl.deleteTexture(texture);
    ownedTextures.delete(texture);
  }
  function clearTwins() {
    for (const { output } of twins) output.remove();
    for (const image of cloneImages) image.style.display = '';
    twins = []; cloneImages = []; twinLookup = null;
  }
  function prepareTwins(lookup) {
    if (lookup === twinLookup) return;
    clearTwins();
    twinLookup = lookup;
    for (const original of originals) {
      const clone = lookup.get(original);
      if (clone) cloneImages.push(clone);
    }
    for (const item of [...runs, ...stills]) {
      const anchor = lookup.get(item.anchor);
      if (!anchor) continue;
      const output = outputBefore(anchor);
      const twin = { ...item, output };
      twins.push(twin);
      if (item.entries) {
        twin.presenter = output.getContext('bitmaprenderer');
        if (!twin.presenter) throw Error('split bitmap presentation unavailable');
      } else {
        output.width = item.output.width; output.height = item.output.height;
        output.style.cssText = item.output.style.cssText;
        const ctx = output.getContext('2d');
        if (!ctx) throw Error('split artwork copy unavailable');
        ctx.drawImage(item.output, 0, 0);
      }
      output.style.display = active ? 'block' : 'none';
    }
    for (const image of cloneImages) image.style.display = active ? 'none' : '';
  }

  function show(value) {
    if (active === value) return;
    active = value;
    for (const img of [...originals, ...cloneImages]) img.style.display = value ? 'none' : '';
    for (const { output } of [...runs, ...stills, ...twins]) output.style.display = value ? 'block' : 'none';
  }
  function dispose() {
    preparation?.abort();
    preparation = null;
    show(false);
    clearTwins();
    refreshSoft = null;
    if (canvas) {
      canvas.removeEventListener('webglcontextlost', contextLost);
      canvas.removeEventListener('webglcontextrestored', contextRestored);
      if (gl) {
        for (const texture of ownedTextures) gl.deleteTexture(texture);
        ownedTextures.clear();
        if (quadBuffer) gl.deleteBuffer(quadBuffer);
        if (program) gl.deleteProgram(program);
        gl.getExtension('WEBGL_lose_context')?.loseContext();
      }
      quadBuffer = program = null;
    }
    for (const { output } of [...runs, ...stills]) output.remove();
    canvas = gl = null;
    runs = []; stills = []; originals = [];
    for (const e of byId.values()) e.texture = e.animation = null;
  }
  function contextLost(event) {
    event.preventDefault();
    preparation?.abort();
    show(false);
  }
  function contextRestored() {
    // All textures and programs belonged to the lost context. Rebuild on the
    // next owned frame, after releasing the restored but empty context.
    dispose();
    failed = false;
  }
  cleanup.push(dispose);

  function outputBefore(anchor) {
    const output = document.createElement('canvas');
    output.dataset.sgArtwork = '';
    output.setAttribute('aria-hidden', 'true');
    output.style.cssText = 'position:absolute;display:none;pointer-events:none';
    anchor.before(output);
    return output;
  }
  async function init(artScale, signal) {
    for (const names of artworkRuns) {
      const entries = names.map(id => byId.get(id));
      const output = outputBefore(entries[0].rec.el);
      const run = { entries, output, anchor: entries[0].rec.el, set: entries[0].rec.set };
      runs.push(run);
      run.presenter = output.getContext('bitmaprenderer');
      if (!run.presenter) throw Error('bitmap presentation unavailable');
      for (const e of entries) originals.push(...e.rec.inner.querySelectorAll('img'));
    }
    canvas = new OffscreenCanvas(1, 1);
    gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, depth: false, stencil: false, antialias: true });
    if (!gl) throw Error('WebGL unavailable');

    canvas.addEventListener('webglcontextlost', contextLost);
    canvas.addEventListener('webglcontextrestored', contextRestored);
    program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error('shader link failed');
    gl.useProgram(program);
    quadBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);
    const corners = [0, 0, 1, 0, 0, 1, 1, 1];
    for (const e of byId.values()) {
      if (!e.bands) continue;
      const [width, height, points] = e.bands;
      e.geometry = { forward: corners.length / 2, count: points.length * 2 };
      for (const [x, top, bottom] of points) corners.push(x / width, top / height, x / width, bottom / height);
      e.geometry.mirrored = corners.length / 2;
      for (const [x, top, bottom] of points) corners.push(1 - x / width, top / height, 1 - x / width, bottom / height);
    }
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(corners), gl.STATIC_DRAW);
    const attr = gl.getAttribLocation(program, 'corner');
    gl.enableVertexAttribArray(attr);
    gl.vertexAttribPointer(attr, 2, gl.FLOAT, false, 0, 0);
    uniforms = Object.fromEntries(['viewport', 'rect', 'opacity', 'mirror', 'pose', 'pivot'].map(k => [k, gl.getUniformLocation(program, k)]));
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    limits = gl.getParameter(gl.MAX_VIEWPORT_DIMS);
    function upload(image) {
      const texture = gl.createTexture();
      ownedTextures.add(texture);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      for (const axis of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, axis, gl.CLAMP_TO_EDGE);
      for (const filter of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, filter, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
      return texture;
    }
    // Prepare at most two native sources concurrently. Keep the complete DOM scene
    // visible until every presenter is ready to replace it in the same frame.
    async function prepareTexture(source) {
      if (source instanceof HTMLImageElement) await source.decode();
      if (globalThis.scheduler?.yield) await scheduler.yield();
      else await new Promise(resolve => setTimeout(resolve, 0));
      signal.throwIfAborted();
      return upload(source);
    }
    async function inPairs(items, prepare) {
      for (let i = 0; i < items.length; i += 2) {
        await Promise.all(items.slice(i, i + 2).map(prepare));
      }
    }
    gl.uniform4f(uniforms.pose, 1, 0, 0, 0);
    const shared = new Map();
    const softEntries = [];
    for (const run of runs) for (const e of run.entries) {
      if (e.soft) { softEntries.push(e); continue; }
      const image = e.rec.img;
      if (!shared.has(image.src)) shared.set(image.src, []);
      shared.get(image.src).push(e);
    }
    await inPairs([...shared.values()], async entries => {
      const texture = await prepareTexture(entries[0].rec.img);
      for (const entry of entries) entry.texture = texture;
    });

    // CSS blurs the fog image before its parent applies drift/zoom. Bake at
    // native image resolution with transparent padding, once per layout scale.
    function fogSurface(e, scale) {
      const image = e.rec.img, blur = 5 / scale, pad = Math.ceil(4 * blur);
      const surface = new OffscreenCanvas(image.naturalWidth + 2 * pad, image.naturalHeight + 2 * pad);
      const ctx = surface.getContext('2d');
      if (!ctx || !('filter' in ctx)) throw Error('fog preparation unavailable');
      ctx.filter = 'blur(' + blur + 'px)';
      ctx.drawImage(image, pad, pad);
      e.padded = [e.box[0] - pad, e.box[1] - pad, surface.width, surface.height];
      return surface;
    }
    for (const e of softEntries) {
      await e.rec.img.decode();
      signal.throwIfAborted();
      e.texture = await prepareTexture(fogSurface(e, artScale));
    }
    softenAtScale = artScale;
    refreshSoft = scale => {
      if (scale === softenAtScale) return;
      for (const e of softEntries) {
        deleteTexture(e.texture);
        e.texture = upload(fogSurface(e, scale));
      }
      softenAtScale = scale;
      if (gl.getError() !== gl.NO_ERROR) throw Error('fog preparation failed');
    };
    await inPairs(stillImages, async image => {
      const texture = await prepareTexture(image);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      const output = outputBefore(image);
      stills.push({ output, anchor: image });
      if (image === layers.s6fogTemple.img) output.style.filter = 'blur(5px)';
      originals.push(image);
      for (const key of ['width', 'height', 'left', 'top']) output.style[key] = image.style[key];
      const w = image.naturalWidth, h = image.naturalHeight;
      canvas.width = output.width = w;
      canvas.height = output.height = h;
      if (gl.drawingBufferWidth !== w || gl.drawingBufferHeight !== h) throw Error('native artwork size unsupported');
      gl.viewport(0, 0, w, h);
      gl.uniform2f(uniforms.viewport, w, h);
      gl.uniform4f(uniforms.rect, 0, 0, w, h);
      gl.uniform1f(uniforms.opacity, 1);
      gl.uniform1f(uniforms.mirror, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      const presenter = output.getContext('bitmaprenderer');
      if (!presenter) throw Error('bitmap presentation unavailable');
      presenter.transferFromImageBitmap(canvas.transferToImageBitmap());
      deleteTexture(texture);
    });
    if (gl.getError() !== gl.NO_ERROR) throw Error('texture upload failed');
  }

  const stillImages = [...isolatedImages, ...isolatedLayers.map(id => layers[id].img)];
  const requiredImages = [...byId.values()].map(entry => entry.rec.img).concat(stillImages);
  return function draw(viewportWidth, viewportHeight, artWidth, artHeight, baseX, baseY, dpr, reduced, split, visibility, scales, cut, lookup) {
    if (failed) return;
    try {
      if (preparation) return;
      if (!gl) {
        if (!requiredImages.every(image => image.hasAttribute('src'))) return;
        preparation = new AbortController();
        const { signal } = preparation;
        init(artWidth / sceneWidth, signal).then(() => {
          if (!signal.aborted) preparation = null;
        }).catch(() => {
          if (signal.aborted || gl?.isContextLost()) return;
          dispose();
          failed = true;
        });
        return;
      }
      if (gl.isContextLost()) { show(false); return; }
      refreshSoft(artWidth / sceneWidth);
      if (lookup) prepareTwins(lookup);
      const w = Math.round(viewportWidth * dpr), h = Math.round(viewportHeight * dpr);
      if (w < 1 || h < 1 || w > limits[0] || h > limits[1]) throw Error('stage exceeds WebGL limits');
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
      if (gl.drawingBufferWidth !== w || gl.drawingBufferHeight !== h) throw Error('stage backing unavailable');
      // Invert the first set's centered zoom for the canvas box. Apply the zoom
      // to the quads instead, so the backing covers exactly the stage at native DPR.
      baseX = Number(baseX.toFixed(1));
      baseY = Number(baseY.toFixed(1));
      gl.viewport(0, 0, w, h);
      gl.uniform2f(uniforms.viewport, viewportWidth, viewportHeight);
      gl.uniform2f(uniforms.pivot, viewportWidth / 2 + baseX, viewportHeight / 2 + baseY);

      const drawRun = (run, half) => {
        const { entries, output, presenter, set } = run;
        if (!visibility[set]) return;
        const setScale = scales[set];
        const angle = half * cut.angle, shiftX = half * cut.x, shiftY = half * cut.y;
        const radians = angle * Math.PI / 180;
        gl.uniform4f(uniforms.pose, Math.cos(radians), Math.sin(radians), shiftX, shiftY);
        if (output.width !== w) output.width = w;
        if (output.height !== h) output.height = h;
        if (half) {
          setStyle(output, 'left', '50%'); setStyle(output, 'top', '50%');
          setStyle(output, 'width', viewportWidth + 'px'); setStyle(output, 'height', viewportHeight + 'px');
          setStyle(output, 'transformOrigin', '0 0');
          setStyle(output, 'transform', `scale(${1 / setScale}) rotate(${-angle}deg) translate(${-viewportWidth / 2 - baseX - shiftX}px,${-viewportHeight / 2 - baseY - shiftY}px)`);
        } else {
          // Keep the validated first-environment presentation geometry through each fade.
          setStyle(output, 'left', (artWidth / 2 - (viewportWidth / 2 + baseX) / setScale) + 'px');
          setStyle(output, 'top', (artHeight / 2 - (viewportHeight / 2 + baseY) / setScale) + 'px');
          setStyle(output, 'width', viewportWidth / setScale + 'px'); setStyle(output, 'height', viewportHeight / setScale + 'px');
          setStyle(output, 'transform', '');
        }
        gl.clear(gl.COLOR_BUFFER_BIT);
        for (const e of entries) {
          if (!e.opacity) continue;
          let driftX = 0, driftY = 0, opacity = 1;
          if (e.drift && !reduced) {
            if (!e.animation || e.animation.playState === 'idle') {
              e.animation = e.rec.inner.getAnimations().find(a => a.animationName === 'sg-drift');
            }
            const effect = e.animation?.effect;
            const p = effect?.getComputedTiming().progress;
            if (p == null) return false;
            const phase = eased(p);
            driftX = (2 * phase - 1) * e.drift[0] / 100;
            driftY = (2 * phase - 1) * e.drift[1] / 100;
            opacity = e.drift[3] + (1 - e.drift[3]) * phase;
          }
          const [x, y, width, height] = e.padded ?? e.box;
          const s = e.scale;
          const destW = width / sceneWidth * artWidth * s * setScale, destH = height / sceneHeight * artHeight * s * setScale;
          const destY = viewportHeight / 2 + baseY + (e.y + (y / sceneHeight + driftY - .5) * artHeight * s) * setScale;
          gl.bindTexture(gl.TEXTURE_2D, e.texture);
          gl.uniform1f(uniforms.opacity, opacity * e.opacity);
          const drawCopy = (sourceX, mirror) => {
            const destX = viewportWidth / 2 + baseX + (e.x + (sourceX / sceneWidth + driftX + e.wind - .5) * artWidth * s) * setScale;
            if (!angle && (destX + destW < -1 || destX > viewportWidth + 1 || destY + destH < -1 || destY > viewportHeight + 1)) return;
            gl.uniform4f(uniforms.rect, destX, destY, destW, destH);
            gl.uniform1f(uniforms.mirror, mirror);
            // Keep the ordinary quad for small projections where one raster sample
            // might exceed the source-space guard around the ink.
            const geometry = e.geometry && destW * dpr >= e.bands[0] / 2 && destH * dpr >= e.bands[1] / 2 ? e.geometry : null;
            gl.drawArrays(gl.TRIANGLE_STRIP, geometry ? (mirror ? geometry.mirrored : geometry.forward) : 0, geometry?.count ?? 4);

          };
          drawCopy(x, 0);
          if (e.mirrored) { drawCopy(-x - width, 1); drawCopy(2 * sceneWidth - x - width, 1); }
        }
        presenter.transferFromImageBitmap(canvas.transferToImageBitmap());
        return true;
      };
      const waiting = runs.some(run => drawRun(run, split ? -1 : 0) === false) ||
        (split && twins.some(run => run.entries && drawRun(run, 1) === false));
      if (waiting) { show(false); return; }
      show(true);
    } catch {
      show(false);
      if (!gl?.isContextLost()) {
        dispose();
        failed = true;
      }
    }
  };
}
