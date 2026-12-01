import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
const dist = new URL('../dist/', import.meta.url);
const source = new URL('../../parallax/parallax-demo/assets/', import.meta.url);
const names = readdirSync(source).filter(name => name.endsWith('.webp')).sort();
assert.equal(names.length, 78);
for (const name of names) assert.deepEqual(readFileSync(new URL(name, source)), readFileSync(new URL(`parallax/assets/${name}`, dist)));
for (const name of readdirSync(new URL('assets/', dist)).filter(name => /\.(js|css)$/.test(name))) {
  const text = readFileSync(new URL(`assets/${name}`, dist), 'utf8');
  for (const forbidden of ['intro-preview', '__intro', 'Cinematic development preview', 'sg-parallax', '.private/']) assert.ok(!text.includes(forbidden), `${name} contains ${forbidden}`);
}
assert.ok(readFileSync(new URL('.htaccess', dist)).length > 0);
console.log('Production verified: 78 byte-identical canonical WebPs; preview, engine, diagnostics, CSS and private paths excluded; Apache routing present.');
