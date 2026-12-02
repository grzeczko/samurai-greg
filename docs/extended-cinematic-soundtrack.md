# Extended cinematic soundtrack and katana cue

The cinematic uses Bamboo Wind for the opening and Chapters I–III, Dark Mystery for Chapter IV, and Code of the Samurai from Chapter V through the game invitation. The katana’s metallic draw follows the blade reflection and resolves at its final tip pass. The work is on `feature/extended-cinematic-soundtrack` for review.

## Audio and chapter integration

The existing parallax engine emits the rendered chapter to the background audio controller. Darkness Falls is active from story position 2.93 up to 4.08. Adjacent moves preserve the continuous story timeline, and direct jumps deliver the destination’s chapter without emitting intermediate chapters. The audio controller changes tracks only when the selected soundtrack changes, so Chapters V–VII share the same uninterrupted loop. It releases the quieter of two players if a rapid jump needs a third track. The 2.5-second crossfade reverses from the current levels when the visitor changes direction.

The existing Audio On/Off control covers the streaming music and decoded sound effects. The stage prepares the draw sample from Chapter V onward after audio is enabled. Track streams open on demand, with the existing optional desktop metadata prefetch for Dark Mystery. Balanced mobile still uses the existing artwork renderer and image lifecycle.

## Audio assets

| Asset | Format | Source duration | File size |
| --- | --- | ---: | ---: |
| [Code of the Samurai](../sounds/tokyorifft-code-of-the-samurai-432532.mp3) | Stereo MP3, 48 kHz, 256 kb/s | 435.192 s (7:15.192) | 13,926,144 bytes |
| [Draw Sword](../sounds/koiroylers-draw-sword-357574.mp3) | Stereo MP3, 44.1 kHz, 256 kb/s | 2.1159 s | 67,709 bytes |

The draw waveform’s main metallic energy is between about 0.16 s and 0.68 s. The peak was approximately −5.4 dBFS in the 0.44–0.48 s window. The tail falls below approximately −53 dBFS RMS around 0.88 s. The cue plays the source from 0.040 s to 0.920 s at its original rate, fading the last 30 ms. The Web Audio source uses offsets into the original MP3.

## Reflection and playback timing

These times are relative to the start of the 3.4-second katana sequence at story position 6.30. Before the update, the reflection traveled from guard to tip and back to guard. The return window now includes a final pass to the tip. The wind-up and strike landmarks retain their authored times.

| Landmark | Normalized sequence time | Elapsed |
| --- | ---: | ---: |
| Reflection starts at the guard as the blade extends | 0.120 | 408 ms |
| Draw cue starts at normal speed | 0.141 nominal | 480 ms |
| Reflection first reaches the tip | 0.270 | 918 ms |
| Reflection changes direction at the guard | 0.335 | 1,139 ms |
| Final tip pass and cue endpoint | 0.400 | 1,360 ms |
| Slash sound trigger | 0.490 | 1,666 ms |

The engine provides the remaining reflection time when it renders the cue frame. If that frame arrives late, the buffer starts further into the same slice so its ending stays anchored to the reflection. The rendered tip frame closes any remaining voice with a release of up to 15 ms. The slash also clears the draw voice before starting. Reversal, stage suspension and Audio Off stop the cue. Returning below the reflection start rearms it. Resuming after that point or turning audio on after the cue leaves the elapsed sound silent.

## Music ducking

| Setting | Value |
| --- | ---: |
| Draw gain | 65% |
| Background music reduction during the draw | 35% |
| Fade to the ducked level | 200 ms |
| Restore music | 600 ms |
| Normal background music gain | 30% |

The same mixer applies the duck factor to both players’ crossfade gains. Where the browser allows volume writes, a settled music stream reaches 19.5% during the draw. Browsers that keep media-element volume under device control use the existing single-player track switch. The Web Audio cue keeps its own gain there, and the native music stream stays at system volume.

## Files changed

| Area | Files |
| --- | --- |
| Audio mapping, playback and mix | [config.js](../frontend/src/parallax/audio/config.js), [controller.js](../frontend/src/parallax/audio/controller.js), [effects.js](../frontend/src/parallax/audio/effects.js) |
| Katana timeline and React wiring | [engine.js](../frontend/src/parallax/engine/engine.js), [ParallaxExperience.jsx](../frontend/src/parallax/ParallaxExperience.jsx) |
| Coverage | [backgroundAudio.test.js](../frontend/src/parallax/__tests__/backgroundAudio.test.js), [background-audio.spec.js](../frontend/e2e/background-audio.spec.js) |
| Audio asset and demo | [Original draw MP3](../sounds/koiroylers-draw-sword-357574.mp3), [Cinematic recording with audio](media/katana-audio-demo.webm) |

The 6.24-second recording captures the end of Chapter VI, the draw and slash, and the game invitation with the soundtrack. Chromium decoded a 1000 × 650 video stream and a non-silent audio stream.

## Verification

The timing test samples the rendered reflection at its first final-tip frame. It compares the draw voice’s natural or explicit stop time against the browser’s AudioContext clock at that frame. Negative values mean the draw ended before the displayed tip.

| Browser profile | Draw endpoint relative to tip |
| --- | ---: |
| Desktop Chromium | −26.7 ms |
| Desktop WebKit | −8.3 ms |
| Firefox | −35.4 ms |
| iPhone Mobile WebKit profile | −9.4 ms |
| Android Mobile Chromium profile | +0.05 ms |

All five focused runs passed draw-to-slash separation, music ducking and restoration, reverse interruption, pause and resume, replay, and enabling audio after the cue. Every writable-volume profile measured the settled ducked music gain at 19.5%. The broader audio run passed 41 cases, skipped three desktop-only exclusions for the mobile fallback test, and failed one Firefox timing assertion under concurrent load. In that run the first visible tip frame was 187 ms past its authored position, and the draw ended 184 ms before that delayed frame. The focused Firefox rerun measured 35.4 ms.

The 51 frontend unit tests, cinematic production build and targeted ESLint checks passed. Eleven browser checks passed for chapter navigation, responsive rendering and Balanced artwork request, release and restoration behavior. The mobile audio tests also forced the system-volume fallback and verified that it reused one media element. iPhone Safari playback and output latency on physical hardware remain unverified.
