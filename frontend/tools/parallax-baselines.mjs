// Start Vite on 5175, then npm run qa:baselines. Artifacts remain private.
import process from 'node:process';
import { chromium, webkit } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
const directory = fileURLToPath(new URL('../../.private/parallax-integration/m2-baselines/', import.meta.url));
await mkdir(directory, { recursive: true });
const base = process.env.PARALLAX_QA_URL ?? 'http://127.0.0.1:5175';
const captures = [];
const moments = [[0, 0], [.55, 0], [1.45, 0], [2.75, 0], [3.72, 0], [4.6, 0], [5.75, 0], [6.15, 0], [6.4, .22], [6.4, .55], [6.4, 1]];
const results = { date: new Date().toISOString(), conditions: 'Headless, local Vite, full effects, DPR 1. Sequential 5 second samples. Browser emulation, not actual Safari or real devices. Reference Google Fonts requests replaced with the same local licensed font files for comparable typography and network conditions.', browsers: [] };
for (const [name, type] of [['chromium', chromium], ['webkit', webkit]]) {
  const browser = await type.launch();
  for (const viewport of [{ width: 1440, height: 900 }, { width: 768, height: 1024 }, { width: 390, height: 844 }]) {
    for (const integrated of [false, true]) {
      const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
      await page.addInitScript(() => { const pending = new Set(); const raf = requestAnimationFrame, cancel = cancelAnimationFrame; window.requestAnimationFrame = callback => { const id = raf(time => { pending.delete(id); callback(time); }); pending.add(id); return id; }; window.cancelAnimationFrame = id => { pending.delete(id); cancel(id); }; window.__qaFrames = () => pending.size; let seed = 12345; Math.random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; });
      await page.route('https://fonts.googleapis.com/**', route => route.fulfill({ contentType: 'text/css', body: '' }));
      const start = Date.now();
      await page.goto(`${base}${integrated ? '/intro-preview' : '/parallax-reference/#debug'}`);
      await page.waitForFunction(integrated ? () => window.__intro?.getState().ready : () => !!window.__sg);
      if (!integrated) {
        const css = await (await page.request.get(`${base}/src/parallax/fonts.css?direct`)).text();
        await page.addStyleTag({ content: css.replaceAll('SG ', '').replaceAll('./fonts/', '/src/parallax/fonts/') });
        // Drain the demo's already queued initial rAF before freezing a future clock.
        await page.evaluate(() => window.__sg.render(0, 0, performance.now()));
        await page.waitForFunction(() => window.__qaFrames() === 0, null, { polling: 50 });
      }
      if (integrated) await page.locator('.sg-parallax').evaluate(el => window.scrollTo(0, el.offsetTop));
      await page.waitForFunction(() => [...document.images].every(img => img.complete && img.naturalWidth));
      await page.evaluate(async () => { await Promise.all([...document.images].map(img => img.decode().catch(() => {}))); await document.fonts.ready; });
      const loadMs = Date.now() - start;
      const override = await page.addStyleTag({ content: `* { transition: none !important; animation-play-state: paused !important; animation-delay: -16s !important; } [data-sg=debug], #debug, .sg-skip { visibility: hidden !important; }` });
      const label = `${name}-${viewport.width}-${integrated ? 'integrated' : 'original'}`;
      for (const [index, [t, seq]] of moments.entries()) {
        await page.evaluate(([integrated, t, seq]) => (integrated ? window.__intro : window.__sg).render(t, seq, 16000), [integrated, t, seq]);
        await page.waitForTimeout(200);
        const geometry = await page.evaluate(integrated => {
          if (!integrated) {
            // Font swaps can anchor-scroll the demo's overflow:hidden stage.
            // Normalize scroll offsets in the harness, without editing the reference.
            for (const el of document.querySelectorAll('#stage, #scroller, #scene, body, html')) { el.scrollTop = 0; el.scrollLeft = 0; }
            window.scrollTo(0, 0);
          }
          const stage = document.querySelector(integrated ? '[data-sg=stage]' : '#stage');
          return { stage: stage.getBoundingClientRect().toJSON(), scroll: [stage.scrollLeft, stage.scrollTop] };
        }, integrated);
        captures.push({ label, index, geometry });
        await page.screenshot({ path: `${directory}/${label}-${index}.png`, animations: 'allow' });
      }
      await writeFile(`${directory}/capture-geometry.json`, JSON.stringify(captures, null, 2));
      if (process.env.PARALLAX_QA_CAPTURE_ONLY === '1') { await page.close(); continue; }
      await override.evaluate(el => el.remove());
      const cdp = name === 'chromium' ? await page.context().newCDPSession(page) : null;
      if (cdp) await cdp.send('Performance.enable');
      const metrics = async () => cdp ? Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m => [m.name, m.value])) : null;
      const samples = [];
      for (const t of [0, 3.72, 5.75]) {
        await page.evaluate(([integrated, t]) => (integrated ? window.__intro : window.__sg).render(t, 0, performance.now()), [integrated, t]);
        await page.waitForFunction(() => window.__qaFrames() === 0, null, { polling: 50 });
        await page.evaluate(([integrated, t]) => { const api = integrated ? window.__intro : window.__sg; api.render(t, 0, performance.now()); api.resume(); }, [integrated, t]);
        const before = await metrics();
        const frames = await page.evaluate(() => new Promise(resolve => {
          const frames = []; let previous = performance.now(); const start = previous;
          function tick(time) { frames.push(time - previous); previous = time; if (time - start < 5000) requestAnimationFrame(tick); else resolve(frames); }
          requestAnimationFrame(tick);
        }));
        const after = await metrics();
        const sorted = [...frames].sort((a, b) => a - b), sum = frames.reduce((a, b) => a + b, 0);
        samples.push({ activeAnimationLoops: await page.evaluate(() => window.__qaFrames()), story: t, fps: frames.length / (sum / 1000), frameMs: { mean: sum / frames.length, p50: sorted[Math.floor(sorted.length * .5)], p95: sorted[Math.floor(sorted.length * .95)], max: sorted.at(-1) }, intervalsOver25ms: frames.filter(x => x > 25).length, estimatedMissed60HzFrames: frames.reduce((n, x) => n + Math.max(0, Math.round(x / (1000 / 60)) - 1), 0), taskSeconds: cdp ? after.TaskDuration - before.TaskDuration : null, heapBytes: after?.JSHeapUsedSize ?? null });
      }
      const lifecycle = [];
      if (integrated && cdp && viewport.width === 1440) {
        const snapshot = async cycle => {
          await cdp.send('HeapProfiler.collectGarbage');
          const usage = await cdp.send('Runtime.getHeapUsage');
          lifecycle.push({ cycle, ...usage, ...await cdp.send('Memory.getDOMCounters'), remainingAnimationFrames: await page.evaluate(() => window.__qaFrames()), canvases: await page.locator('.sg-parallax canvas').count() });
        };
        await page.getByRole('button', { name: 'Unmount cinematic' }).click();
        await snapshot(0);
        for (let i = 1; i <= 10; i++) {
          await page.getByRole('button', { name: 'Mount cinematic' }).click();
          await page.waitForFunction(() => window.__intro?.getState().ready);
          await page.getByRole('button', { name: 'Unmount cinematic' }).click();
          if (i === 1 || i === 5 || i === 10) await snapshot(i);
        }
      }
      results.browsers.push({ browser: name, version: browser.version(), viewport, devicePixelRatio: 1, integrated, loadMs, lifecycle, renderer: await page.evaluate(() => { const gl = document.createElement("canvas").getContext("webgl"); if (!gl) return "No WebGL: original canvas cloak fallback, painted fog"; const ext = gl.getExtension("WEBGL_debug_renderer_info"); const label = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : "WebGL"; gl.getExtension("WEBGL_lose_context")?.loseContext(); return label; }), samples });
      await writeFile(`${directory}/measurements.json`, JSON.stringify(results, null, 2));
      console.log(label, 'complete'); await page.close();
    }
  }
  await browser.close();
}
