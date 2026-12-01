import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';

// The committed demo is the only source of runtime art; no symlinks or export tools.
export function parallaxAssets() {
  const directory = resolve(import.meta.dirname, '../../parallax/parallax-demo/assets');
  const files = readdirSync(directory).filter(name => name.endsWith('.webp')).sort();
  if (files.length !== 78) throw new Error(`Expected 78 canonical WebPs, found ${files.length}`);
  return {
    name: 'canonical-parallax-assets',
    configureServer(server) {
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
    generateBundle() {
      for (const name of files) this.emitFile({ type: 'asset', fileName: `parallax/assets/${name}`, source: readFileSync(resolve(directory, name)) });
    },
  };
}
