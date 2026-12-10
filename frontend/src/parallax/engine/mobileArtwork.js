import { mobileArtworkUrl } from './mobileOpening.js';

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
const visibleRanges = Object.values(ranges).map(group => group.visible);
const preparationTimeoutMs = 8000;
const visibleWaitLimitMs = 12000;

// Filter the balanced phone layers before their elements or sources enter the loader.
const omittedLayers = new Set([
  'fog1', 'fog2', 'fog3', 'fog4', 'fog5', 'cloudshade',
  's5fogFar', 's5fogMid', 's5fogFront', 's6fogMtn', 's6fogLine', 's6fogTemple',
  'hills', 'tree', 'lantern',
  'storm', 'lanternGlow', 's6lanterns', 's6glow', 'slashGlow',
]);

export function createMobileArtwork(profile) {
  const groups = new Map();
  const pending = new Set();
  const maxPreparations = 3;
  let suspendedAt = null, waitingSince = null;
  let preparingDestination = false;

  function finish(entry, ready) {
    pending.delete(entry);
    entry.ticket = null;
    entry.ready = ready;
    entry.failed = !ready;
    if (!ready) entry.img.removeAttribute('src');
  }

  function start(entry, now) {
    const { img, src } = entry;
    const ticket = { startedAt: now, rejected: false };
    pending.add(entry);
    entry.ticket = ticket;
    img.src = src;
    try {
      img.decode().then(() => {
        if (entry.ticket !== ticket) return;
        finish(entry, true);
        if (preparingDestination && suspendedAt === null) fillSlots(performance.now());
      }, () => {
        if (entry.ticket === ticket) ticket.rejected = true;
      });
    } catch {
      // A missing or throwing decode() can still produce a usable DOM image.
      ticket.rejected = true;
    }
  }

  function fillSlots(now) {
    // Let artwork needed for the next paint claim a slot before lookahead.
    for (const priority of [true, false]) {
      for (const group of groups.values()) {
        if (!group.active || group.needed !== priority) continue;
        for (const entry of group.images) {
          if (pending.size >= maxPreparations) return;
          if (!entry.ticket && !entry.ready && !entry.failed) start(entry, now);
        }
      }
    }
  }
  return {
    suspend() {
      suspendedAt ??= performance.now();
    },
    destroy() {
      for (const entry of pending) entry.ticket = null;
      pending.clear();
      groups.clear();
    },
    includes(layerId) {
      return !omittedLayers.has(layerId);
    },
    add(img, src, box) {
      const name = src.split('/').at(-1);
      const phase = name === 's5_01_sunset_sky.webp' ? 'sunset' : name.split('_')[0];
      const group = groups.get(phase) ?? { images: [], active: false };
      group.images.push({ img, src: mobileArtworkUrl(src, box, profile) });
      groups.set(phase, group);
    },
    prepare(target, previous, destination) {
      const now = performance.now();
      preparingDestination = profile === 'low' && destination !== undefined;
      if (suspendedAt !== null) {
        const paused = now - suspendedAt;
        for (const entry of pending) entry.ticket.startedAt += paused;
        if (waitingSince !== null) waitingSince += paused;
        suspendedAt = null;
      }
      // If every layer still on screen also belongs to the destination, we
      // can start its remaining layers without exceeding its own footprint.
      const withinDestinationBudget = preparingDestination && visibleRanges.every(visible =>
        contains(visible, destination) || !contains(visible, previous) && !contains(visible, target));
      for (const [phase, group] of groups) {
        const { visible, preload } = ranges[phase];
        const needed = contains(visible, target);
        if (group.needed !== needed) waitingSince = null;
        group.needed = needed;
        const nearby = contains(preload, target);
        const ahead = profile === 'balanced' && target < visible[0] && nearby ||
          preparingDestination && contains(visible, destination) && (withinDestinationBudget || nearby);
        const keep = (profile ? needed || ahead : contains(preload, target)) || contains(visible, previous);
        if (group.active && !keep) {
          for (const entry of group.images) {
            pending.delete(entry);
            entry.ticket = null;
            entry.img.removeAttribute('src');
            entry.ready = false;
            entry.failed = false;
          }
        }
        group.active = keep;
      }
      const atWaitLimit = waitingSince !== null && now - waitingSince >= visibleWaitLimitMs;
      for (const entry of pending) {
        const { ticket, img } = entry;
        const expired = now - ticket.startedAt >= preparationTimeoutMs;
        if ((ticket.rejected || expired || atWaitLimit) && img.complete && img.naturalWidth > 0) finish(entry, true);
        else if (expired) finish(entry, false);
      }
      fillSlots(now);
      let waiting = false;
      for (const group of groups.values()) {
        if (!group.needed) continue;
        for (const entry of group.images) {
          if (entry.ready) continue;
          // The mobile frame owner routes this terminal error to the static story.
          if (entry.failed || atWaitLimit) throw new Error('Cinematic artwork unavailable: ' + entry.src);
          waiting = true;
        }
      }
      waitingSince = waiting ? waitingSince ?? now : null;
      return !waiting;
    },
  };
}
