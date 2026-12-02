// Prepare incoming artwork shortly before its first visible use. Keep both
// groups during fades, then drop image references as the story moves on.
const ranges = {
  s1: { visible: [0, 4.45], preload: [0, 4.65] },
  s2: { visible: [0.7, 4.45], preload: [0.2, 4.65] },
  s3: { visible: [1.85, 3.05], preload: [1.25, 3.25] },
  s4: { visible: [2.8, 4.45], preload: [2.2, 4.65] },
  s5: { visible: [3.9, 5.45], preload: [3.25, 5.65] },
  sunset: { visible: [3.9, Infinity], preload: [3.25, Infinity] },
  s6: { visible: [4.9, Infinity], preload: [4.3, Infinity] },
  s7: { visible: [6.3, Infinity], preload: [5.6, Infinity] },
  char: { visible: [0, Infinity], preload: [0, Infinity] },
};
const contains = ([start, end], position) => position >= start && position <= end;

// Filter the balanced phone layers before their elements or sources enter the loader.
const omittedLayers = new Set([
  'fog1', 'fog2', 'fog3', 'fog4', 'fog5', 'cloudshade',
  's5fogFar', 's5fogMid', 's5fogFront', 's6fogMtn', 's6fogLine', 's6fogTemple',
  'hills', 'tree', 'lantern',
  'storm', 'demon', 'lanternGlow', 's6lanterns', 's6glow', 'slashGlow',
]);

export function createMobileArtwork() {
  const groups = new Map();
  return {
    includes(layerId) {
      return !omittedLayers.has(layerId);
    },
    add(img, src, [, , width, height]) {
      const name = src.split('/').at(-1);
      const phase = name === 's5_01_sunset_sky.webp' ? 'sunset' : name.split('_')[0];
      const group = groups.get(phase) ?? { images: [], active: false, ready: false };
      const mobileSrc = width * height >= 1_000_000 ? '/parallax/mobile/' + name : src;
      group.images.push({ img, src: mobileSrc });
      groups.set(phase, group);
    },
    prepare(target, previous) {
      let ready = true;
      for (const [phase, group] of groups) {
        const { visible, preload } = ranges[phase];
        const needed = contains(visible, target);
        const keep = contains(preload, target) || contains(visible, previous);
        if (keep !== group.active) {
          group.active = keep;
          group.ready = false;
          for (const { img, src } of group.images) {
            if (keep) img.src = src;
            else img.removeAttribute('src');
          }
        }
        if (!needed) continue;
        if (!group.ready) group.ready = group.images.every(({ img }) => img.complete && img.naturalWidth);
        if (!group.ready) ready = false;
      }
      return ready;
    },
  };
}
