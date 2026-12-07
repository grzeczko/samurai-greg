import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import sharp from 'sharp';
import { artworkBands } from './artwork-bands.js';
import { MOBILE_RENDERING } from '../src/parallax/engine/mobileBudget.js';

// Build optimized mobile variants from the existing approved mobile WebPs.
export function parallaxAssets() {
  const directory = resolve(import.meta.dirname, '../../parallax/parallax-demo/assets');
  const files = readdirSync(directory).filter(name => name.endsWith('.webp')).sort();
  if (files.length !== 78) throw new Error(`Expected 78 canonical WebPs, found ${files.length}`);
  const mobileDir = resolve(import.meta.dirname, '../public/parallax/mobile');
  const mobileFiles = readdirSync(mobileDir).filter(name => name.endsWith('.webp')).sort();
  const variants = new Map();
  function mobileVariant(profile, filename) {
    const key = `${profile}/${filename}`;
    if (!variants.has(key)) {
      const image = sharp(resolve(mobileDir, filename));
      const { artworkScale } = MOBILE_RENDERING[profile];
      const encoded = image.metadata().then(({ width, height }) => image
        .resize(Math.round(width * artworkScale), Math.round(height * artworkScale), { fit: 'fill' })
        .webp({ quality: 88, alphaQuality: 100 })
        .toBuffer());
      variants.set(key, encoded);
      encoded.catch(() => variants.delete(key));
    }
    return variants.get(key);
  }
  return {
    name: 'canonical-parallax-assets',
    resolveId(id) {
      if (id === 'virtual:parallax-artwork-bands') return '\0' + id;
    },
    async load(id) {
      if (id !== '\0virtual:parallax-artwork-bands') return;
      const bands = {};
      for (const filename of files.filter(name => name.startsWith('s1_'))) {
        const path = resolve(directory, filename);
        this.addWatchFile(path);
        const geometry = await artworkBands(path);
        if (geometry) bands[filename.slice(0, -5)] = geometry;
      }
      return 'export default ' + JSON.stringify(bands) + ';';
    },
    configureServer(server) {
      for (const profile of Object.keys(MOBILE_RENDERING)) {
        server.middlewares.use(`/parallax/mobile-${profile}/`, async (request, response, next) => {
          const name = (request.url ?? '').split('?')[0].slice(1);
          if (!mobileFiles.includes(name)) return next();
          try {
            response.setHeader('Content-Type', 'image/webp');
            response.end(await mobileVariant(profile, name));
          } catch (error) { next(error); }
        });
      }
      server.middlewares.use('/parallax/assets/', (request, response, next) => {
        const name = decodeURIComponent((request.url ?? '').split('?')[0].slice(1));
        if (!files.includes(name)) return next();
        response.setHeader('Content-Type', 'image/webp'); response.end(readFileSync(resolve(directory, name)));
      });
      // Read-only original for reproducible private comparison captures.
      server.middlewares.use('/parallax-reference/', (request, response, next) => {
        const name = (request.url ?? '').split('?')[0].slice(1) || 'index.html';
        if (!/^(index\.html|css\/main\.css|js\/(main|manifest)\.js|assets\/[\w-]+\.webp)$/.test(name)) return next();
        response.setHeader('Content-Type', name.endsWith('.js') ? 'text/javascript' : name.endsWith('.css') ? 'text/css' : name.endsWith('.webp') ? 'image/webp' : 'text/html');
        response.end(readFileSync(resolve(directory, '..', name)));
      });
    },
    async generateBundle() {
      for (const name of files) this.emitFile({ type: 'asset', fileName: `parallax/assets/${name}`, source: readFileSync(resolve(directory, name)) });
      for (const profile of Object.keys(MOBILE_RENDERING)) {
        for (const name of mobileFiles) {
          this.emitFile({ type: 'asset', fileName: `parallax/mobile-${profile}/${name}`, source: await mobileVariant(profile, name) });
        }
      }
    },
  };
}
