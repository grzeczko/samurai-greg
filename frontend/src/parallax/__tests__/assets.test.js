import { it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { ASSETS, NYC_LIGHTS } from '../engine/manifest.js';

it('resolves every manifest URL to one of the 78 committed canonical WebPs', () => {
  const directory = new URL('../../../../parallax/parallax-demo/assets/', import.meta.url);
  const files = readdirSync(directory).filter(name => name.endsWith('.webp'));
  const urls = [...Object.values(ASSETS), NYC_LIGHTS].map(value => value.src);
  expect(files).toHaveLength(78);
  expect(new Set(urls.map(url => url.replace('assets/', '')))).toEqual(new Set(files));
  for (const url of urls) expect(readFileSync(new URL(url.replace('assets/', ''), directory)).length).toBeGreaterThan(0);
});
