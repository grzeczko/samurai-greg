// WebKit can grant playback permission per element. A silent PCM clip
// authorizes an element without loading any chapter music.
const SILENCE = 'data:audio/wav;base64,UklGRiwAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQgAAACAgICAgICAgA==';

export function primeCinematicMedia(media) {
  media.muted = false;
  media.src = SILENCE;
  const clear = () => {
    // The controller may have assigned the real cue before play settles.
    if (media.src !== SILENCE) return;
    media.pause();
    media.removeAttribute('src');
    media.load();
  };
  try { return Promise.resolve(media.play()).then(() => { clear(); return true; }, () => { clear(); return false; }); }
  catch { clear(); return Promise.resolve(false); }
}

export function prepareCinematicMedia() {
  const media = new Audio();
  media.preload = 'none';
  const players = [media];
  if (navigator.vendor === 'Apple Computer, Inc.') {
    try {
      media.volume = 0;
      if (media.volume === 0) {
        const spare = new Audio();
        spare.preload = 'none';
        players.push(spare);
      }
    } catch { /* One element is sufficient when volume is system-controlled. */ }
  }
  players.forEach(player => { void primeCinematicMedia(player); });
  return players;
}
