# Samurai Greg cinematic background audio

The seven-chapter cinematic starts silent for new visitors. The fixed Audio On/Off sign controls the soundtrack and stores the visitor’s choice on the device. The local implementation is on `feature/cinematic-background-audio` for review.

## Chapter selection and playback

The controller uses the chapter index already emitted by the parallax engine and displayed by the story rail. Darkness Falls is index 3. The rail treats progress from 2.93 up to 4.08 as Chapter IV, while the chapter card uses its existing display interval. The same active-chapter callback drives desktop, the DOM renderer in Balanced mode, and both scroll directions. Activating audio once Chapter IV is active starts Dark Mystery directly.

| Setting | Value |
| --- | --- |
| Chapters I–III | Bamboo Wind |
| Chapter IV track | Dark Mystery |
| Chapters V–VII | Code of the Samurai |
| Playback volume | 30% where media volume is writable |
| Chapter crossfade | 2,500 ms |
| Toggle fade | 500 ms |
| Media start timeout | 15 seconds |
| Sign motion | 1.8-second damped swing. First cue after about 5 seconds, then randomized 20–35 second intervals while off |

All three tracks loop. The controller waits for incoming playback before beginning a crossfade and reverses from the current levels when the chapter changes mid-fade. If a rapid jump calls for a third track while both players are audible, the controller fades the quieter player out over 160 ms and reuses it. Disabling audio fades the active mix and pauses the players. Tab backgrounding, cinematic handoff, and leaving the stage stop playback immediately. The current chapter is selected again when the cinematic resumes.

The preference is stored under `samurai-greg-background-audio`. Returning visitors who saved On get a playback attempt after the scene and current chapter are ready. If the browser blocks playback, the sign shows Off until playback succeeds from an eligible gesture. Storage failure leaves the toggle usable for the current session. If an incoming track fails, the audible outgoing track can continue while the controller waits for a retry.

## Assets and loading

| Track and canonical path | Format | Size |
| --- | --- | ---: |
| [Bamboo Wind](../sounds/djovan-bamboo-wind-serenity-497194.mp3) | MP3, 256 kb/s, 48 kHz stereo | 8,574,720 bytes |
| [Dark Mystery](../sounds/alexgrohl-dark-mystery-trailer-taking-our-time-131566.mp3) | MP3, 256 kb/s, 44.1 kHz stereo | 1,537,253 bytes |
| [Code of the Samurai](../sounds/tokyorifft-code-of-the-samurai-432532.mp3) | MP3, 256 kb/s, 48 kHz stereo | 13,926,144 bytes |

Vite emits hashed URLs for the original files. The first visit creates zero media elements and sends zero soundtrack requests while audio is Off. Playback uses native streaming with `preload="none"` and at most two elements. In Chapter III, desktop may request Dark Mystery metadata when audio is already playing and the browser reports a 4G connection with data saving disabled. Balanced mode omits this metadata preload. Code of the Samurai loads on demand beginning with Chapter V. A local Vite request returned HTTP 206 for a Bamboo Wind byte range.

The controller allocates no full-track PCM buffers and uses one short-lived animation-frame chain only during volume ramps. The sign uses a CSS transform and a scheduled timer, both suspended when hidden. The sign retains a stable accessible name and exposes its pressed state. The browser owns native media buffering. Unmounting pauses the players, clears their sources, and removes timers and listeners.

Safari can grant autoplay permission per element. During a trusted gesture, the controller can prime Safari’s spare player with a tiny inline silent clip. On browsers that reject writes to media volume, the controller reuses one native element, switches sources at chapter changes, and uses the device volume. In that mode, source changes can have a short buffering gap and the toggle takes effect immediately. [WebKit autoplay guidance](https://webkit.org/blog/7734/auto-play-policy-changes-for-macos/), [Apple iOS media volume guidance](https://developer.apple.com/library/archive/documentation/AudioVideo/Conceptual/Using_HTML5_Audio_Video/Device-SpecificConsiderations/Device-SpecificConsiderations.html)

## Cinematic sound effects

The finale starts the [Sword Slash and Swing MP3](../sounds/daviddumaisaudio-sword-slash-and-swing-185432.mp3) on the first frame of the forward blade strike. The clip’s loudest section lands during the on-screen cut. The 50,688-byte effect is fetched from Chapter VI onward while audio is enabled and plays once at 45% gain over the soundtrack using Web Audio. Rewinding, reduced-motion reveals, and still-frame rendering are silent. Replaying the animated strike triggers the cue again.

Chapter VI starts the [Ethereal Choir MP3](../sounds/yodguard-ethereal_choir_voices-2-534657.mp3) when the temple is fully visible and the Golden Résumé reaches half of its glow animation. The 96,768-byte effect is prepared from Chapter V while audio is enabled and plays at 25% gain. It shares the katana cue’s Web Audio context and plays again after the visitor leaves the temple scene and returns.

## Changed files

- [Audio configuration](../frontend/src/parallax/audio/config.js) and [playback controller](../frontend/src/parallax/audio/controller.js)
- [Cinematic sound effect playback](../frontend/src/parallax/audio/effects.js)
- [Accessible audio sign](../frontend/src/parallax/audio/AudioSign.jsx) and [styling and motion](../frontend/src/parallax/audio/audio-sign.css)
- [React lifecycle integration](../frontend/src/parallax/ParallaxExperience.jsx) and [engine activity hook](../frontend/src/parallax/engine/engine.js)
- [Vitest cases](../frontend/src/parallax/__tests__/backgroundAudio.test.js), [Playwright audio cases](../frontend/e2e/background-audio.spec.js), [browser matrix](../frontend/playwright.config.js), and [production smoke coverage](../frontend/e2e-production/homepage.spec.js)
- [Desktop screenshot](screenshots/background-audio-desktop.png) and [mobile screenshot](screenshots/background-audio-mobile.png)

## Verification

- All 49 frontend unit tests and ESLint passed.
- Both cinematic cues passed in each of the five desktop and mobile Playwright profiles after the Golden Résumé cue was added.
- All 27 audio browser checks passed across the matrix and a targeted rerun of the single-player fallback after fixing a pending-source race. The matrix covered desktop Chromium, Firefox, WebKit, and the Android and iPhone emulation profiles. The mobile checks exercised Balanced mode, real MP3 playback, single-tap activation, and a simulated browser that ignores volume writes.
- Installed desktop Chrome played and stopped the soundtrack. Installed desktop Safari reported tab audio after opt-in and through the Chapter IV transition, then cleared its tab audio indicator after toggle-off. iOS Safari in the iPhone 17 simulator rendered the control below the chapter rail and within the notch and browser safe areas.
- Both production configurations built successfully and passed two smoke tests each. With the intro enabled, the smoke test verified that the built page starts with zero soundtrack requests and loads only Bamboo Wind on opt-in.
- Before Code of the Samurai was added, the existing Playwright suite reported 99 passes, 29 skips, and six failures on its first run. The desktop WebKit game handoff and mobile WebKit quest dialog passed isolated reruns. The artwork context-loss failure reproduced on unchanged `main` in both Chromium profiles. The mobile resize test also timed out on `main` while waiting for all images, which Balanced mode loads by chapter. The SwiftShader cloak-recovery test timed out at full size on the feature branch and reproduced the same startup timeout on both branches at a compact viewport.

Physical iPhone and Android verification remains. The remaining checks are the actual iOS volume path and transition gap, repeated forward and reverse navigation on cellular, app switching and system audio interruptions, device rotation, and sustained memory use alongside Balanced artwork.

## Screenshots

**Desktop Chrome at the opening, Audio Off**

![The opening scene with the fixed Audio Off sign below the top-right navigation](screenshots/background-audio-desktop.png)

**iPhone 13 profile in Playwright WebKit, Chapter IV, Audio On**

![Darkness Falls in Balanced mode with the Audio On sign below the mobile chapter rail](screenshots/background-audio-mobile.png)
