import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createMobileArtwork } from '../engine/mobileArtwork.js';

const crossroads = 's5_04_crossroads_mountains';
const sunset = 's5_01_sunset_sky';
const mastery = count => Array.from({ length: count }, (_, index) => artwork('s3_piece_' + index));
let now, loader;

beforeEach(() => {
  now = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  loader = createMobileArtwork();
});

afterEach(() => vi.restoreAllMocks());

function artwork(name) {
  const attempts = [];
  const img = {
    complete: false,
    naturalWidth: 0,
    removeAttribute() {
      delete this.src;
      this.complete = false;
      this.naturalWidth = 0;
    },
    decode() {
      const attempt = Promise.withResolvers();
      attempts.push(attempt);
      return attempt.promise;
    },
  };
  loader.add(img, '/parallax/assets/' + name + '.webp', [0, 0, 100, 100]);
  return {
    img,
    attempts,
    load() {
      img.complete = true;
      img.naturalWidth = 100;
    },
  };
}

async function prepare(target, previous = target, elapsed = 0) {
  now += elapsed;
  await Promise.resolve();
  return loader.prepare(target, previous);
}

it('gates ordinary image loads until decode succeeds', async () => {
  const layer = artwork(crossroads);
  expect(await prepare(3.92)).toBe(false);
  layer.load();
  expect(await prepare(3.92, 3.72, 7999)).toBe(false);
  layer.attempts[0].resolve();
  expect(await prepare(3.92)).toBe(true);
});

it('picks up native pixels arriving after decode rejection', async () => {
  const layer = artwork(crossroads);
  expect(await prepare(3.72)).toBe(true);
  layer.attempts[0].reject(new Error('Decode rejected before image load'));
  expect(await prepare(3.92, 3.72, 1)).toBe(false);
  layer.load();
  expect(await prepare(3.92, 3.72, 1)).toBe(true);
  expect(layer.attempts).toHaveLength(1);
});

it('uses available pixels at the eight-second preparation deadline', async () => {
  const layer = artwork(sunset);
  expect(await prepare(3.92)).toBe(false);
  layer.load();
  expect(await prepare(3.92, 3.72, 7999)).toBe(false);
  expect(await prepare(3.92, 3.72, 1)).toBe(true);
});

it('reports a required image with no usable pixels at the preparation deadline', async () => {
  const layer = artwork(crossroads);
  expect(await prepare(3.72)).toBe(true);
  expect(await prepare(3.92, 3.72, 7999)).toBe(false);
  await expect(prepare(3.92, 3.72, 1)).rejects.toThrow(/Cinematic artwork unavailable: .*mountains/);
  expect(layer.img.src).toBeUndefined();
  expect(layer.attempts).toHaveLength(1);
});

it('starts required work immediately after abandoning all three preparation slots', async () => {
  const abandoned = mastery(4);
  const incoming = [artwork(crossroads), artwork(sunset), artwork('s5_05_crossroads')];
  expect(await prepare(1.45)).toBe(true);
  expect(abandoned.map(layer => layer.attempts.length)).toEqual([1, 1, 1, 0]);
  expect(await prepare(4.6, 1.45)).toBe(false);
  expect(abandoned.every(layer => layer.img.src === undefined)).toBe(true);
  expect(incoming.map(layer => layer.attempts.length)).toEqual([1, 1, 1]);
  for (const layer of incoming) layer.attempts[0].resolve();
  expect(await prepare(4.6)).toBe(true);
});

it('prepares a released phase again on reverse navigation and isolates late callbacks', async () => {
  const layers = mastery(4);
  expect(await prepare(2.81)).toBe(false);
  expect(await prepare(4.6, 1.45)).toBe(true);
  expect(await prepare(2.81, 4.6)).toBe(false);
  expect(layers.map(layer => layer.attempts.length)).toEqual([2, 2, 2, 0]);
  layers[0].attempts[0].resolve();
  layers[1].load();
  layers[1].attempts[0].reject();
  layers[2].attempts[1].resolve();
  expect(await prepare(2.81)).toBe(false);
  expect(layers[3].attempts).toHaveLength(1);
  layers[3].attempts[0].resolve();
  expect(await prepare(2.81)).toBe(false);
  layers[0].attempts[1].resolve();
  expect(await prepare(2.81)).toBe(false);
  layers[1].attempts[1].resolve();
  expect(await prepare(2.81)).toBe(true);
});

it('excludes explicit suspension from both timeout budgets', async () => {
  const layers = mastery(4);
  expect(await prepare(2.81)).toBe(false);
  for (const layer of layers.slice(0, 3)) layer.attempts[0].resolve();
  expect(await prepare(2.81, 2.81, 7000)).toBe(false);
  const last = layers[3];
  last.load();
  loader.suspend();
  now += 30_000;
  loader.suspend();
  expect(await prepare(2.81, 2.81, 30_000)).toBe(false);
  expect(await prepare(2.81, 2.81, 4999)).toBe(false);
  expect(await prepare(2.81, 2.81, 1)).toBe(true);
});

it('limits continuous waiting across batches to twelve active seconds', async () => {
  const layers = mastery(7);
  expect(await prepare(2.81)).toBe(false);
  for (const layer of layers.slice(0, 3)) layer.attempts[0].resolve();
  expect(await prepare(2.81, 2.81, 7000)).toBe(false);
  for (const layer of layers.slice(3, 6)) layer.attempts[0].resolve();
  expect(await prepare(2.81, 2.81, 4999)).toBe(false);
  await expect(prepare(2.81, 2.81, 1)).rejects.toThrow(/Cinematic artwork unavailable: .*piece_6/);
});

it('starts a new wait budget when retargeting changes the required phase set', async () => {
  const layers = mastery(7);
  const incoming = artwork(crossroads);
  expect(await prepare(2.81)).toBe(false);
  for (const layer of layers.slice(0, 3)) layer.attempts[0].resolve();
  expect(await prepare(2.81, 2.81, 7000)).toBe(false);
  expect(await prepare(4.6, 1.45, 5000)).toBe(false);
  incoming.attempts[0].resolve();
  expect(await prepare(4.6)).toBe(true);
});

it('invalidates pending preparations on teardown', async () => {
  const layers = mastery(4);
  expect(await prepare(2.81)).toBe(false);
  loader.destroy();
  layers[0].attempts[0].resolve();
  layers[1].attempts[0].reject();
  expect(await prepare(2.81, 2.81, 20_000)).toBe(true);
  expect(layers.map(layer => layer.attempts.length)).toEqual([1, 1, 1, 0]);
});

it('uses the confirmed Low destination to prepare Mastery without delaying Chapter II', async () => {
  loader = createMobileArtwork('low');
  const layers = mastery(25);
  const demon = artwork('s4_04_demon_samurai');
  const crossroadsLayer = artwork(crossroads);

  expect(loader.prepare(0, 0)).toBe(true);
  expect(loader.prepare(1.45, 1.45)).toBe(true);
  expect(layers.every(layer => !layer.img.src)).toBe(true);
  expect(loader.prepare(1.45, 1.45, 2.81)).toBe(true);
  expect(layers.filter(layer => layer.img.src)).toHaveLength(3);
  // A finished decode offers its slot to the next piece even between paints.
  for (const [i, layer] of layers.entries()) {
    expect(layer.attempts).toHaveLength(1);
    layer.attempts[0].resolve();
    await Promise.resolve();
    expect(layers.filter(piece => piece.img.src)).toHaveLength(Math.min(i + 4, layers.length));
  }
  expect(loader.prepare(1.86, 1.8, 2.81)).toBe(true);
  expect(demon.attempts).toHaveLength(1);
  expect(loader.prepare(2.25, 2.18, 2.81)).toBe(true);
  expect(demon.attempts).toHaveLength(1);
  expect(loader.prepare(2.81, 2.7, 2.81)).toBe(false);
  demon.attempts[0].resolve();
  await Promise.resolve();
  expect(loader.prepare(2.81, 2.7, 2.81)).toBe(true);
  expect(crossroadsLayer.img.src).toBeUndefined();
});

it('starts reverse Mastery preparation immediately when its destination contains the outgoing layers', () => {
  loader = createMobileArtwork('low');
  const layers = mastery(4);
  const crossroadsLayer = artwork(crossroads);
  expect(loader.prepare(3.72, 3.72, 2.81)).toBe(true);
  expect(layers.filter(layer => layer.img.src)).toHaveLength(3);
  expect(crossroadsLayer.img.src).toBeUndefined();
});

it('stops Low destination work on suspension or retarget and ignores cancelled decodes', async () => {
  loader = createMobileArtwork('low');
  const layers = mastery(5);
  expect(loader.prepare(1.45, 1.45, 2.81)).toBe(true);
  loader.suspend();
  layers[0].attempts[0].resolve();
  await Promise.resolve();
  expect(layers.filter(layer => layer.img.src)).toHaveLength(3);
  expect(loader.prepare(1.45, 1.45, .55)).toBe(true);
  layers[1].attempts[0].resolve();
  await Promise.resolve();
  expect(layers.every(layer => !layer.img.src)).toBe(true);
  expect(layers[3].attempts).toHaveLength(0);
});
