import { test, expect } from '@playwright/test';
import { exitFullscreenQuest, hidden, mockGameApi, observeExperiences, primaryDestination } from './helpers/experience.js';

const preference = 'samurai-greg-audio';
const audioButton = page => page.getByRole('button', { name: 'Background audio' });
const mediaState = page => page.evaluate(() => window.__soundtrackMedia.map(audio => ({
  src: audio.getAttribute('src') ?? '',
  paused: audio.paused,
  volume: audio.volume,
  muted: audio.muted,
  loop: audio.loop,
})));
const track = async (page, title) => (await mediaState(page)).find(audio => audio.src.includes(title));
const audible = audio => audio && !audio.paused && !audio.muted && audio.volume > 0;
const render = (page, progress, sequence = 0) =>
  page.evaluate(([progress, sequence]) => window.__testIntro.render(progress, sequence), [progress, sequence]);
const toggleAudio = (page, isMobile) => isMobile ? audioButton(page).tap() : audioButton(page).press('Enter');

async function seek(page, progress, chapter) {
  await page.evaluate(progress => window.__testIntro.setProgress(progress), progress);
  await page.waitForFunction(chapter => window.__testIntro.getState().chapter === chapter, chapter);
}

async function instrument(page) {
  await page.addInitScript(() => {
    window.__soundtrackMedia = [];
    window.Audio = new Proxy(window.Audio, {
      construct(Target, args) {
        const element = new Target(...args);
        window.__soundtrackMedia.push(element);
        return element;
      },
    });
  });
  await mockGameApi(page);
  await observeExperiences(page);
}

async function open(page) {
  await page.goto('/');
  await page.waitForFunction(() => window.__testIntro?.getState().ready);
  await expect(audioButton(page)).toBeVisible();
}

test('starts silent, crossfades the native loops across Darkness Falls, and releases media on handoff', async ({ page, isMobile }) => {
  await instrument(page);
  const mediaRequests = [];
  page.on('request', request => {
    if (request.resourceType() === 'media') mediaRequests.push(request.url());
  });
  await open(page);
  const control = audioButton(page);
  await expect(control).toHaveAttribute('aria-pressed', 'false');
  expect(await mediaState(page)).toEqual([]);
  expect(mediaRequests.filter(url => /bamboo-wind|dark-mystery|code-of-the-samurai/.test(url))).toEqual([]);
  if (isMobile) await expect(page.locator('.mobile-cinematic .sg-parallax')).toBeVisible();

  await toggleAudio(page, isMobile);
  await expect(control).toHaveAttribute('aria-pressed', 'true', { timeout: 15000 });
  await expect.poll(async () => (await track(page, 'bamboo-wind'))?.volume).toBe(.3);
  expect(await track(page, 'bamboo-wind')).toMatchObject({ paused: false, loop: true });
  expect(mediaRequests.some(url => /dark-mystery|code-of-the-samurai/.test(url))).toBe(false);

  const rail = page.getByRole('navigation', { name: 'Story chapters' });
  await rail.getByRole('button', { name: 'The Final Quest' }).click();
  await expect(rail.getByRole('button', { name: 'The Final Quest' })).toHaveAttribute('aria-current', 'step');
  expect(await track(page, 'dark-mystery')).toBeUndefined();

  // Story rail owns [2.93, 4.08) for Darkness Falls. Exercise both exact
  // threshold crossings and a rapid return while the previous mix is active.
  await expect.poll(async () => (await track(page, 'code-of-the-samurai'))?.volume).toBe(.3);
  await seek(page, 2.92, 2);
  await expect.poll(async () => (await track(page, 'bamboo-wind'))?.volume).toBe(.3);
  expect(Boolean(audible(await track(page, 'dark-mystery')))).toBe(false);
  await seek(page, 2.94, 3);
  await expect.poll(async () => {
    const bamboo = await track(page, 'bamboo-wind');
    const dark = await track(page, 'dark-mystery');
    return Boolean(audible(bamboo) && audible(dark));
  }, { timeout: 12000 }).toBe(true);
  await expect.poll(async () => (await track(page, 'dark-mystery'))?.volume).toBe(.3);
  await seek(page, 4.09, 4);
  await expect.poll(async () => {
    const dark = await track(page, 'dark-mystery');
    const samurai = await track(page, 'code-of-the-samurai');
    return Boolean(audible(dark) && audible(samurai));
  }, { timeout: 15000 }).toBe(true);
  await seek(page, 5.75, 5);
  await expect.poll(async () => (await track(page, 'code-of-the-samurai'))?.volume).toBe(.3);
  await seek(page, 4.07, 3);
  await expect.poll(async () => (await track(page, 'code-of-the-samurai'))?.paused, { timeout: 10000 }).toBe(isMobile ? undefined : true);
  expect(await track(page, 'dark-mystery')).toMatchObject({ paused: false, volume: .3, loop: true });
  await seek(page, 2.92, 2);
  await expect.poll(async () => (await track(page, 'dark-mystery'))?.paused, { timeout: 10000 }).toBe(isMobile ? undefined : true);
  expect(await track(page, 'bamboo-wind')).toMatchObject({ paused: false, volume: .3 });
  expect(await mediaState(page)).toHaveLength(2);

  const primary = page.getByRole('navigation', { name: 'Primary', exact: true });
  await primary.getByRole('button', { name: /Play Game/ }).click();
  await expect(control).toHaveCount(0);
  await expect.poll(async () => (await mediaState(page)).every(audio => audio.paused)).toBe(true);
  if (isMobile) {
    const rotate = page.getByRole('dialog', { name: /rotate your device/i });
    await expect(rotate).toBeVisible();
    const { width, height } = page.viewportSize();
    await page.setViewportSize({ width: height, height: width });
    await expect(rotate).toBeHidden();
    await expect(page.locator('.objective-screen')).toBeVisible();
  }
  await expect(page.locator('.objective-screen')).toBeVisible();
  await exitFullscreenQuest(page);
  await (await primaryDestination(page, 'Résumé')).click();
  await expect.poll(async () => (await mediaState(page)).every(audio => audio.src === '')).toBe(true);
});

test('one gesture from an already active Chapter IV, preference restoration, autoplay rejection and visibility', async ({ page, isMobile }) => {
  await instrument(page);
  await page.addInitScript(() => {
    for (const name of ['click', 'keydown']) {
      document.addEventListener(name, event => {
        if (event.isTrusted) window.__allowRestoredAudio = true;
      }, true);
    }
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function (...args) {
      if (localStorage.getItem('samurai-greg-audio') === 'on' &&
          !window.__allowRestoredAudio) {
        return Promise.reject(new DOMException('Test autoplay policy', 'NotAllowedError'));
      }
      return play.apply(this, args);
    };
  });
  await open(page);
  await seek(page, 3.72, 3);
  await toggleAudio(page, isMobile);
  await expect(audioButton(page)).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(async () => (await track(page, 'dark-mystery'))?.paused).toBe(false);
  expect(await track(page, 'dark-mystery')).toMatchObject({ loop: true });
  expect(await track(page, 'bamboo-wind')).toBeUndefined();
  expect(await page.evaluate(key => localStorage.getItem(key), preference)).toBe('on');

  await page.reload();
  await expect(audioButton(page)).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(async () => {
    const players = await mediaState(page);
    return players.length > 0 && players.every(player => player.paused);
  }).toBe(true);
  await page.locator('.sg-parallax').press('Shift');
  await expect.poll(async () => (await mediaState(page)).some(audible)).toBe(true);
  await hidden(page, true);
  await expect.poll(async () => (await mediaState(page)).every(audio => audio.paused)).toBe(true);
  await hidden(page, false);
  await expect(audioButton(page)).toHaveAttribute('aria-pressed', 'true');
  await toggleAudio(page, isMobile);
  await expect(audioButton(page)).toHaveAttribute('aria-pressed', 'false');
  await page.reload();
  await expect(audioButton(page)).toHaveAttribute('aria-pressed', 'false');
  expect(await mediaState(page)).toEqual([]);
});

test('the chronicle preserves playback on close and crossfades through chapter navigation', async ({ page, isMobile }) => {
  await instrument(page);
  await open(page);
  await toggleAudio(page, isMobile);
  await expect(audioButton(page)).toHaveAttribute('aria-pressed', 'true');
  const stage = page.locator('.sg-parallax');
  const press = button => isMobile ? button.tap() : button.click();
  await press(stage.getByRole('button', { name: 'Mastery', exact: true }));
  const trigger = stage.locator('.chapter[data-chapter=III].reading').getByRole('button', { name: 'Read the Chapter' });
  const dialog = stage.getByRole('dialog');
  const musicTime = () => page.evaluate(() => window.__soundtrackMedia.find(audio => audio.src.includes('bamboo-wind'))?.currentTime ?? 0);
  await expect.poll(musicTime).toBeGreaterThan(.5);
  const before = await musicTime();
  await press(trigger);
  await press(dialog.getByRole('button', { name: 'Close chapter' }));
  await expect(dialog).toBeHidden();
  expect(await musicTime()).toBeGreaterThanOrEqual(before);
  expect(await track(page, 'bamboo-wind')).toMatchObject({ paused: false, loop: true });
  await press(trigger);
  await press(dialog.getByRole('button', { name: 'Next Darkness Falls' }));
  await expect(dialog).toHaveAccessibleName('Darkness Falls');
  await expect.poll(async () => (await track(page, 'dark-mystery'))?.volume).toBe(.3);
  expect(await track(page, 'dark-mystery')).toMatchObject({ paused: false, loop: true });
});

test('sign is fixed, safe from navigation, and available throughout the seven chapters', async ({ page, isMobile }) => {
  await instrument(page);
  await open(page);
  const control = audioButton(page);
  await expect(control).toHaveCSS('position', 'fixed');
  const initialBox = await control.boundingBox();
  expect(initialBox.width).toBeGreaterThanOrEqual(44);
  expect(initialBox.height).toBeGreaterThanOrEqual(44);
  const primary = await page.getByRole('navigation', { name: 'Primary', exact: true }).boundingBox();
  const rail = await page.getByRole('navigation', { name: 'Story chapters' }).boundingBox();
  expect(initialBox.y).toBeGreaterThanOrEqual(primary.y + primary.height);
  if (isMobile) expect(initialBox.y).toBeGreaterThanOrEqual(rail.y + rail.height);
  for (const progress of [.55, 1.45, 2.75, 3.72, 4.6, 5.75, 6.15, 6.4]) {
    await render(page, progress, progress === 6.4 ? 1 : 0);
    await expect(control).toBeInViewport();
    expect(await control.boundingBox()).toEqual(initialBox);
  }
});

test('sign schedules a damped swing, suspends in the background, and honors reduced motion', async ({ page, isMobile }) => {
  await instrument(page);
  await page.clock.install();
  // The preview keeps the animated story available with reduced motion on mobile.
  await page.goto('/intro-preview');
  await page.locator('.sg-parallax').evaluate(el => window.scrollTo(0, el.offsetTop));
  const control = audioButton(page);
  await expect(control).toBeVisible();
  const suspension = control.locator('.sg-audio-sign__suspension');
  await expect(suspension).toHaveCSS('animation-name', 'none');
  await page.clock.fastForward(5000);
  await expect(suspension).toHaveCSS('animation-name', 'sg-audio-swing');
  // An animationend from the browser clears the transform state for the next cycle.
  await expect(suspension).toHaveCSS('animation-name', 'none');
  await hidden(page, true);
  await page.clock.fastForward(36_000);
  await expect(suspension).toHaveCSS('animation-name', 'none');
  await hidden(page, false);
  await page.clock.fastForward(36_000);
  await expect(suspension).toHaveCSS('animation-name', 'sg-audio-swing');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(suspension).toHaveCSS('animation-name', 'none');
  await page.clock.fastForward(36_000);
  await expect(suspension).toHaveCSS('animation-name', 'none');
  await toggleAudio(page, isMobile);
  await page.clock.fastForward(1000);
  await expect(control).toHaveAttribute('aria-pressed', 'true');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.clock.fastForward(36_000);
  await expect(suspension).toHaveCSS('animation-name', 'none');
  await toggleAudio(page, isMobile);
  await page.clock.fastForward(1000);
  await expect(control).toHaveAttribute('aria-pressed', 'false');
  await page.clock.fastForward(36_000);
  await expect(suspension).toHaveCSS('animation-name', 'sg-audio-swing');
});

test('missing soundtrack keeps the preference and chapter navigation available', async ({ page, isMobile }) => {
  await instrument(page);
  await page.route(/bamboo-wind[^/?]*\.mp3\?import&url$/, route => route.fulfill({
    contentType: 'application/javascript',
    body: "export default '/missing-bamboo-wind.mp3';",
  }));
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await open(page);
  const requested = page.waitForRequest('**/missing-bamboo-wind.mp3');
  await toggleAudio(page, isMobile);
  await requested;
  // Mobile releases the failed source, so its URL can disappear before the first poll.
  await expect.poll(async () => (await mediaState(page)).filter(audio => audio.loop).map(audio => audio.paused),
    { timeout: 15000 }).toEqual([true]);
  await expect(audioButton(page)).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Darkness Falls', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Darkness Falls', exact: true })).toHaveAttribute('aria-current', 'step');
  expect(errors).toEqual([]);
});

test('mobile volume fallback switches native sources with one media element', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Uses the Balanced mobile intro');
  await instrument(page);
  await page.addInitScript(() => {
    Object.defineProperty(HTMLMediaElement.prototype, 'volume', { get: () => 1, set() {} });
  });
  await open(page);
  await toggleAudio(page, isMobile);
  await expect(audioButton(page)).toHaveAttribute('aria-pressed', 'true');
  expect(await track(page, 'bamboo-wind')).toMatchObject({ paused: false, muted: false });
  await seek(page, 3.72, 3);
  await expect.poll(async () => Boolean(audible(await track(page, 'dark-mystery')))).toBe(true);
  await seek(page, 4.6, 4);
  await expect.poll(async () => Boolean(audible(await track(page, 'code-of-the-samurai')))).toBe(true);
  expect(await mediaState(page)).toHaveLength(1);
  await toggleAudio(page, isMobile);
  await expect(audioButton(page)).toHaveAttribute('aria-pressed', 'false');
  expect(await mediaState(page)).toEqual([expect.objectContaining({ src: '', paused: true, muted: true })]);
});

test('the katana sound plays on the forward strike and stays silent while muted or rewinding', async ({ page, isMobile }) => {
  await instrument(page);
  await page.addInitScript(() => {
    window.__slashStarts = [];
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.buffer.duration < 2) {
        window.__slashStarts.push({ sequence: window.__testIntro.getState().sequence, duration: this.buffer.duration });
      }
      return start.apply(this, args);
    };
  });
  const fetches = [];
  page.on('request', request => {
    if (request.resourceType() === 'fetch' && /sword-slash-and-swing[^/?]*\.mp3$/.test(request.url())) {
      fetches.push(request.url());
    }
  });
  const starts = () => page.evaluate(() => window.__slashStarts);
  const waitForSequence = threshold => page.waitForFunction(
    threshold => window.__testIntro.getState().sequence >= threshold, threshold,
  );
  async function rewind() {
    await seek(page, 5.75, 5);
    await page.waitForFunction(() => window.__testIntro.getState().sequence === 0);
  }

  await open(page);
  await seek(page, 6.4, 6);
  await waitForSequence(.65);
  expect(await starts()).toEqual([]);
  expect(fetches).toEqual([]);

  await rewind();
  await toggleAudio(page, isMobile);
  await expect(audioButton(page)).toHaveAttribute('aria-pressed', 'true');
  await seek(page, 6.4, 6);
  await waitForSequence(.7);
  const cues = await starts();
  expect(cues).toHaveLength(1);
  expect(cues[0].sequence).toBeGreaterThanOrEqual(.49);
  expect(cues[0].sequence).toBeLessThan(.53);
  expect(cues[0].duration).toBeCloseTo(1.584, 2);
  expect(fetches).toHaveLength(1);
  expect(await track(page, 'code-of-the-samurai')).toMatchObject({ paused: false });

  await rewind();
  expect(await starts()).toHaveLength(1);
  await seek(page, 6.4, 6);
  await waitForSequence(.7);
  expect(await starts()).toHaveLength(2);
});

test('the choir plays when the Golden Résumé lights up and rearms after leaving the temple', async ({ page, isMobile }) => {
  await instrument(page);
  await page.addInitScript(() => {
    window.__resumeReveals = [];
    const decode = AudioContext.prototype.decodeAudioData;
    AudioContext.prototype.decodeAudioData = async function (...args) {
      const buffer = await decode.apply(this, args);
      if (buffer.duration > 3 && buffer.duration < 3.1) window.__revealReady = true;
      return buffer;
    };
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.buffer.duration > 3 && this.buffer.duration < 3.1) {
        const artwork = document.querySelector('[data-sg="set-w6"] img[src$="s6_08_golden_resume.webp"]');
        window.__resumeReveals.push({
          progress: window.__testIntro.getState().progress,
          brightness: Number(artwork.closest('.layer').style.filter.match(/brightness\(([\d.]+)\)/)[1]),
        });
      }
      return start.apply(this, args);
    };
  });
  const fetches = [];
  page.on('request', request => {
    if (request.resourceType() === 'fetch' && /ethereal_choir[^/?]*\.mp3$/.test(request.url())) fetches.push(request.url());
  });
  const reveals = () => page.evaluate(() => window.__resumeReveals);
  await open(page);
  await seek(page, 5.72, 5);
  expect(await reveals()).toEqual([]);
  expect(fetches).toEqual([]);

  await seek(page, 4.6, 4);
  await toggleAudio(page, isMobile);
  await page.waitForFunction(() => window.__revealReady);
  expect(fetches).toHaveLength(1);
  await seek(page, 5.24, 5);
  expect(await reveals()).toEqual([]);
  await page.evaluate(() => window.__testIntro.setProgress(5.65));
  await page.waitForFunction(() => window.__testIntro.getState().progress === 5.65 &&
    Number(document.querySelector('[data-sg="set-w6"] img[src$="s6_08_golden_resume.webp"]')
      .closest('.layer').style.filter.match(/brightness\(([\d.]+)\)/)[1]) > .98);
  expect(await reveals()).toEqual([]);
  await page.evaluate(() => window.__testIntro.setProgress(5.70));
  await expect.poll(reveals).toEqual([{ progress: 5.70, brightness: expect.any(Number) }]);
  expect((await reveals())[0].brightness).toBeGreaterThan(1);

  await seek(page, 5.1, 4);
  await seek(page, 5.72, 5);
  expect(await reveals()).toHaveLength(1);
  await seek(page, 4.6, 4);
  await seek(page, 5.72, 5);
  expect(await reveals()).toHaveLength(2);
  expect(fetches).toHaveLength(1);
});

test('the draw ends at the final tip pass, ducks the music, and stops on interruption', async ({ page, isMobile }, testInfo) => {
  test.setTimeout(75000);
  await instrument(page);
  await page.addInitScript(() => {
    window.__drawCues = [];
    window.__drawsReady = false;
    const decode = AudioContext.prototype.decodeAudioData;
    AudioContext.prototype.decodeAudioData = async function (...args) {
      const buffer = await decode.apply(this, args);
      if (Math.abs(buffer.duration - 2.116) < .02) window.__drawsReady = true;
      return buffer;
    };
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (when, offset, duration) {
      if (Math.abs(this.buffer.duration - 2.116) < .02) {
        const engine = window.__testIntro;
        const cue = { offset, duration, start: engine.getState().sequence, passes: [], minVolume: 1 };
        window.__drawCues.push(cue);
        const stop = this.stop.bind(this);
        this.stop = at => {
          cue.stopAt = at ?? this.context.currentTime;
          return stop(at);
        };
        const audio = window.__soundtrackMedia.find(media => media.src.includes('code-of-the-samurai'));
        const blade = document.querySelector('[data-sg=world] .fx-glint:nth-child(2)');
        const observer = new MutationObserver(() => {
          const { running, sequence } = engine.getState();
          cue.minVolume = Math.min(cue.minVolume, audio.volume);
          cue.passes.push({ sequence, left: parseFloat(blade.style.left) });
          if (!running || sequence >= .4) {
            cue.tip = sequence >= .4 ? blade.style.left : null;
            const audioEnd = Math.min(cue.stopAt ?? Infinity, when + duration);
            cue.audioEnd = audioEnd;
            cue.errorMs = (audioEnd - this.context.currentTime) * 1000;
            observer.disconnect();
          }
        });
        observer.observe(blade, { attributes: true, attributeFilter: ['style'] });
        this.addEventListener('ended', () => {
          cue.end = engine.getState().sequence;
          if (!engine.getState().running || cue.end < .12) observer.disconnect();
        }, { once: true });
      } else if (Math.abs(this.buffer.duration - 1.584) < .02 && window.__drawCues.length) {
        window.__drawCues.at(-1).slashAt = when;
      }
      return start.call(this, when, offset, duration);
    };
  });
  const cues = () => page.evaluate(() => window.__drawCues);
  await open(page);
  await seek(page, 5.75, 5);
  await toggleAudio(page, isMobile);
  await page.waitForFunction(() => window.__drawsReady);
  await expect.poll(async () => (await track(page, 'code-of-the-samurai'))?.volume).toBeCloseTo(.3, 2);
  await page.getByRole('navigation', { name: 'Story chapters' }).getByRole('button', { name: 'Enter the Game' }).click();
  const draw = page.getByRole('button', { name: 'Draw Your Sword' });
  if (isMobile) await draw.tap();
  else await draw.press('Enter');
  await expect.poll(async () => parseFloat((await cues())[0]?.tip)).toBeCloseTo(54.296875, 3);
  const [first] = await cues();
  await testInfo.attach('draw timing', { body: JSON.stringify(first), contentType: 'application/json' });
  expect(first.start).toBeGreaterThan(.14);
  expect(first.start).toBeLessThan(.18);
  expect(first.offset + first.duration).toBeCloseTo(.92, 4);
  expect(Math.abs(first.errorMs)).toBeLessThanOrEqual(50);
  expect(first.minVolume).toBeCloseTo(.195, 2);
  expect(first.passes.some(({ sequence, left }) => sequence > .32 && sequence < .35 && left < 39)).toBe(true);
  await expect.poll(async () => (await track(page, 'code-of-the-samurai'))?.volume).toBeCloseTo(.3, 2);
  await expect.poll(async () => (await cues())[0].slashAt).toBeGreaterThan(first.audioEnd);

  await seek(page, 5.75, 5);
  await page.waitForFunction(() => window.__testIntro.getState().sequence === 0);
  // Reverse the story in the same browser callback that observes the replayed cue.
  await page.evaluate(() => {
    const reverse = () => {
      if (window.__drawCues.length === 2) window.__testIntro.setProgress(5.75);
      else requestAnimationFrame(reverse);
    };
    window.__testIntro.setProgress(6.4);
    requestAnimationFrame(reverse);
  });
  await expect.poll(async () => (await cues())[1]?.end).toBeLessThan(.30);
  await page.waitForFunction(() => window.__testIntro.getState().sequence === 0);
  expect(await cues()).toHaveLength(2);
  await page.evaluate(() => {
    const engine = window.__testIntro;
    const pause = () => {
      if (window.__drawCues.length === 3) engine.pause();
      else requestAnimationFrame(pause);
    };
    engine.setProgress(6.4);
    requestAnimationFrame(pause);
  });
  await page.waitForFunction(() => !window.__testIntro.getState().running && window.__drawCues[2]?.stopAt !== undefined);
  await page.evaluate(() => window.__testIntro.resume());
  await page.waitForFunction(() => window.__testIntro.getState().sequence >= .5);
  expect(await cues()).toHaveLength(3);
  await seek(page, 5.75, 5);
  await page.waitForFunction(() => window.__testIntro.getState().sequence === 0);

  await toggleAudio(page, isMobile);
  await expect(audioButton(page)).toHaveAttribute('aria-pressed', 'false');
  await seek(page, 6.4, 6);
  await page.waitForFunction(() => window.__testIntro.getState().sequence >= .5);
  await toggleAudio(page, isMobile);
  await expect(audioButton(page)).toHaveAttribute('aria-pressed', 'true');
  expect(await cues()).toHaveLength(3);
});
