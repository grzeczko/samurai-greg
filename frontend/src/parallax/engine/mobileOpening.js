import { ASSETS } from './manifest.js';

// Only the layers used at story position zero. The renderer still assigns and
// decodes the images through the existing three-slot preparation queue.
const openingLayers = [
  's1_01_sky', 's1_02_clouds_dark', 's1_06_river_lake', 's1_08_far_mountains',
  's1_09_fog_valley', 's1_10_village_pagodas', 's1_11_waterfall',
  's1_13_left_cliffs', 's1_15_midground_terrain', 's1_21_foreground_rocks',
  'char_24_samurai_shadow', 'char_26_samurai_body', 'char_27_cloak_frame_02',
];

export function mobileArtworkUrl(src, [, , width, height]) {
  return width * height >= 1_000_000 ? '/parallax/mobile/' + src.split('/').at(-1) : src;
}

export const mobileOpeningUrls = openingLayers.map(key => {
  const { src, box } = ASSETS[key];
  return mobileArtworkUrl('/parallax/' + src, box);
});
