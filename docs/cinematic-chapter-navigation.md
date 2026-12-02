# Cinematic chapter navigation

The cinematic advances one chapter per deliberate wheel gesture or swipe. Previous and Next stay at the bottom of the stage, and the chapter indicators provide direct access through the finale. The work is on the local `feature/cinematic-chapter-navigation` branch for review.

## Existing scrolling behavior

The React homepage mounted a parallax engine with one animation loop. Its story clock fed the camera, scene fades, particles, captions, progress indicators, the Golden Résumé reveal and the katana sequence. Wheel input added `deltaY / 600` to the target on every event and canceled an in-flight chapter move. The easing and speed cap governed how fast the camera reached that target. A single trackpad fling or repeated wheel detents could still move the target through several chapters, even while the captions were animating in. Swipes, keyboard commands and chapter indicators already moved to timeline stops, but the desktop scrollbar continuously scrubbed the clock.

The rail selected the active chapter 0.12 timeline units before its caption entered. Darkness Falls was active over `[2.93, 4.08)`, for example, and Bamboo Wind, Dark Mystery and Code of the Samurai followed that active chapter signal. The katana begins at `6.30` and rewinds below `6.22`. It runs on a separate 3.4-second clock and reveals the existing game invitation.

| Chapter | Active chapter interval | Original caption interval | Original stop | Updated stop |
| --- | --- | --- | ---: | ---: |
| I · The Beginning | `[0, 0.93)` | `[0.28, 0.98)` | 0.55 | 0.55 |
| II · The Journey | `[0.93, 1.83)` | `[1.05, 1.88)` | 1.45 | 1.45 |
| III · Mastery | `[1.83, 2.93)` | `[1.95, 2.90)` | 2.75 | 2.81 |
| IV · Darkness Falls | `[2.93, 4.08)` | `[3.05, 3.88)` | 3.72 | 3.72 |
| V · The Crossroads | `[4.08, 5.18)` | `[4.20, 4.92)` | 4.60 | 4.60 |
| VI · The Final Quest | `[5.18, 5.94)` | `[5.30, 6.02)` | 5.75 | 5.75 |
| VII · Enter the Game | `[5.94, 6.40]` | `[6.06, 6.33)`, until the early katana draw | 6.40 | 6.40, with the caption held until the world starts to split |

The original opening is at `0`. At `2.81` the fifth Mastery label has finished revealing and the icon row is still at full opacity. The updated Chapter VII caption holds through the katana wind-up and gives way to the existing game invitation during the split.

## Navigation and input

The existing controller owns the visible chapter, destination, in-flight transition and progress through the chapter. Adjacent navigation interpolates the original timeline. A distant rail, keyboard or desktop progress-track jump cuts to its destination. Balanced mobile holds the last rendered frame until the required destination artwork is ready. This keeps intermediate captions and audio cues from activating. A direct selection can replace a pending move from its last rendered position. Playback pauses offscreen and resumes with the same controller. Chapter metadata and labels come from the existing captions.

Wheel capture applies to the visible stage and groups events by the gap between them. One burst can trigger one move, including a tail that outlasts the camera movement. Directional input can move from Chapter I back to the opening. The Previous button is disabled on Chapter I, Home returns to the opening, and End selects Chapter VII. The final Next button is disabled, and forward page scrolling resumes after the katana reveal. The desktop progress track selects a chapter on release. On touch devices the top row of chapter indicators and the current chapter at the bottom provide direct access and orientation.

The swipe handler leaves horizontal gestures, screen-edge gestures, pinch zoom and overflowing captions with the browser. Overflowing captions can take focus and use the vertical scroll keys within the caption. The persistent controls keep focus during chapter changes and announce the active title. Compact layouts reserve space for the navigation and safe-area insets. Phones already use a static portfolio when reduced motion is requested. When the cinematic remains mounted, reduced motion moves directly to a stop and uses the existing reduced-motion finale.

The same rendered chapter signal drives the existing audio controller. Bamboo Wind plays in the opening and Chapters I–III and V–VII. Chapter IV crossfades to Dark Mystery, with a 2.5-second return to Bamboo Wind from either direction where media volume is writable. Browser-managed volume retains the existing single-player source-switch fallback. The saved audio preference and the sword and résumé sound effects use the existing controllers.

## Configuration

| Setting | Default |
| --- | --- |
| Adjacent move | 1,400 ms |
| Reduced-motion move | 0 ms |
| Quiet gap that starts a fresh wheel burst | 180 ms |
| Minimum separation after an accepted wheel gesture | 400 ms |
| Wheel detent threshold | 48 normalized px |
| Trackpad pixel threshold | 72 cumulative px |
| Vertical swipe threshold | 48 CSS px |
| Swipe intent | 8 CSS px with vertical travel exceeding horizontal travel by 25% |
| Screen edge reserved for browser gestures | 24 CSS px |

The browser does not label wheel events by physical device. Line and page units are normalized, and a single pixel event of at least 100 px uses the mouse threshold. Smaller pixel events accumulate. These values are in [navigation.js](../frontend/src/parallax/engine/navigation.js).

## Rendering and memory

Desktop keeps its existing startup asset gate and subsequent lazy streaming. The artwork renderer retains its WebGL and DOM fallback paths and the single animation loop. Balanced mobile still decodes at most three images at a time, retains the visible scene while its successor prepares, drops obsolete image source references and restores them when returning. The existing layer exclusions remain in place, including the heavy Chapter IV storm and demon layers on phones. A long jump asks the existing mobile loader for assets used by the destination at its resting frame.

## Files changed

| Area | Files |
| --- | --- |
| Timeline and controls | [navigation.js](../frontend/src/parallax/engine/navigation.js), [engine.js](../frontend/src/parallax/engine/engine.js), [template.js](../frontend/src/parallax/engine/template.js) |
| Layout | [parallax.css](../frontend/src/parallax/parallax.css), [cinematic-home.css](../frontend/src/components/cinematic-home.css) |
| Soundtrack | [controller.js](../frontend/src/parallax/audio/controller.js), [config.js](../frontend/src/parallax/audio/config.js), [cinematic audio notes](cinematic-background-audio.md) |
| Unit coverage | [navigation.test.js](../frontend/src/parallax/__tests__/navigation.test.js), [backgroundAudio.test.js](../frontend/src/parallax/__tests__/backgroundAudio.test.js) |
| Browser coverage | [chapter-navigation.spec.js](../frontend/e2e/chapter-navigation.spec.js), [background-audio.spec.js](../frontend/e2e/background-audio.spec.js), [mobile-homepage.spec.js](../frontend/e2e/mobile-homepage.spec.js), [parallax.spec.js](../frontend/e2e/parallax.spec.js), [parallax-resize.spec.js](../frontend/e2e/parallax-resize.spec.js), [polish.spec.js](../frontend/e2e/polish.spec.js), [playwright.config.js](../frontend/playwright.config.js) |

## Before and after

| View | Before | After | Chapter at rest |
| --- | --- | --- | --- |
| Desktop Chromium, 1440 × 900 | [Opening](screenshots/cinematic-navigation/before-desktop.jpg) | [Opening with controls](screenshots/cinematic-navigation/after-desktop.jpg) | [Mastery](screenshots/cinematic-navigation/chapter-desktop.jpg) |
| Chromium Pixel 7 profile, 412 × 839 CSS px | [Opening](screenshots/cinematic-navigation/before-mobile.jpg) | [Opening with controls](screenshots/cinematic-navigation/after-mobile.jpg) | [The Final Quest](screenshots/cinematic-navigation/chapter-mobile.jpg) |

[Opening in Safari on the iPhone 17e simulator](screenshots/cinematic-navigation/iphone-safari.jpg)

## Verification

| Check | Result |
| --- | --- |
| Frontend unit suite, cinematic production build and targeted ESLint | 51 tests passed, build completed, and changed JavaScript passed lint |
| Chapter navigation and audio | All 14 applicable navigation checks passed across Chromium, Firefox, desktop WebKit and both mobile profiles, including the isolated Firefox rerun. Audio chapter mapping and preference checks passed. |
| Desktop Safari | Next, Previous, the direct jump to Chapter VII and the game invitation passed in installed Safari. |
| iPhone 17e simulator Safari | The stage, chapter dock and browser toolbar fit in portrait. The simulator was available for visual inspection. Native Safari swipe automation was unavailable. |
| Mobile touch | Chromium’s Pixel 7 profile passed forward and reverse browser touch input, horizontal gesture release and native document scroll after the finale. Mobile WebKit passed the cancelable touch-event and rotation checks. |
| Desktop layout and game handoff | All 12 isolated checks passed in Chromium and WebKit, including compact opening layout, full quest completion, game input and route cleanup. |
| Rendering and memory | All four desktop and mobile resize regressions passed. Both Balanced profiles peaked at three simultaneous artwork decodes and passed skipped-request, image-release and reverse-restoration checks. The NYC window-atlas test passed. |

The initial parallel Playwright run recorded 135 passes, 43 skips and 21 failures. Targeted reruns passed the navigation, audio, resize, desktop layout and game-handoff checks above. Chromium context-loss rendering and the game retry fixture also failed on the base revision `a86b587`. The SwiftShader recovery runs timed out. The original mobile resize fixture waited for every image at startup. The updated fixture follows the progressive artwork loader and passed in both mobile profiles.

Physical iPhone and Android touch, browser back gestures, pinch zoom, hardware trackpad momentum and device memory pressure still need device verification. The wheel tests exercised desktop wheel input and a separately generated trackpad momentum stream.
