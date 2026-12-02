# Samurai Greg scene layout review

The cinematic opening and Phaser title card now share the professional identity in `frontend/src/components/gameHeaderCopy.js`. The opening still leads with Samurai Greg and the Golden Résumé quest, followed by Gregory Rzeczko, 25+ Years of Experience and **Principal Software Architect & Engineer**. Both screens carry the approved creative roles, technical disciplines and tagline. The Phaser title card makes room for the new copy within the existing 1024 × 600 game canvas and keeps the quest progression, animated character, Begin the Quest, Hall of Fame and audio control. The integrated game shell continues to provide its Control Codex.

## Settled chapter audit

The review used the controlled navigation stops and waited for each card and scene to settle. The captures include 1920 × 1080 desktop, 1440 × 900 desktop, 1280 × 720 laptop, 1024 × 540 short desktop, and emulated tablet, phone portrait and phone landscape. The complete local capture set is in `.private/scene-aware/samurai-greg-before-and-after.zip`. Chapters I–VII correspond to files ending in `-1.jpg` through `-7.jpg`. The archive also contains comparison sheets and capture geometry.

| Chapter | Protected artwork | Observed before | Composition after |
| --- | --- | --- | --- |
| I · The Beginning | Waterfall, village approach, valley ridge and Samurai | The tall card masked the riverbank and much of the village. A portrait crop also cut off the waterfall. | The card sits low on desktop so the waterfall and village read above it. Phone portrait prioritizes the Samurai and ridge in its narrower crop. |
| II · The Journey | NYC skyline, lit windows and Samurai | The card covered the left approach to the city and part of the lower skyline. | A lower card preserves the towers and visible windows. A tall, wide viewport has room to show the full text inline. |
| III · Mastery | Five sequential icons, beams and labels, plus the skyline | The card ran into the foreground near the icons. The phone crop cut off icons once the sequence settled. | The caption sits below the icon band. The Balanced renderer fits and centers the existing icon strip on narrower screens, with the same lighting sequence. |
| IV · Darkness Falls | Helmet, red eyes, storm silhouette and the opposing Samurai | On desktop, the card covered the bottom of the eyes and most of the silhouette. Balanced mobile omitted the demon layer entirely. | A 340 px maximum-width lower-left card and a shorter default reading surface put the face above the card. Balanced mobile uses the existing smaller demon WebP. A portrait crop brings both characters into view, and a slight vertical offset clears the landscape crop. |
| V · The Crossroads | Signpost, diverging paths, sunset and Samurai | The large caption competed with the signpost and road. The phone crop centered on the Samurai. | The panel stays left and low. The Balanced portrait camera slides toward the signpost while keeping the Samurai in view. The painted signpost and road are the scene's Nashville cues. |
| VI · The Final Quest | Temple gate, stairs, lanterns and Golden Résumé | Much of the left approach and temple foreground sat behind the caption. | The low, compact card leaves the central gate and illuminated résumé visible. |
| VII · Enter the Game | Samurai and sword silhouette, reflection, slash and game invitation | The caption occupied most of the left side and the sword action sat below the lengthy text. | The sword action is next to the reader control. The card clears as the slash reveals the final game invitation. |

At 1440 × 900, Chapter IV’s panel went from 500 × 609 px to 340 × 295 px. In phone portrait it went from 358 × 264 px to 340 × 173 px. None of the 49 final default-state captures had measurable nested overflow. The expanded reader, forced overflow and high zoom remain independently scrollable.

## Reading and accessibility

Chapter layout settings in `frontend/src/data/cinematicStory.js` define desktop width, height, horizontal inset, vertical lift, padding and opacity. Container queries adapt the card to tighter viewports. The standard preview shows a title, subtitle and opening quote. Taller compositions can also show the first paragraph. Short landscape shows the heading and actions with the story available in the reader.

**Read full chapter** opens a native dialog labeled by the chapter heading. It uses the existing narrative nodes, including the closing lines and thematic keywords. Escape and Close chapter return focus to the opening control. The modal keeps the chapter and underlying page position, with no change to the soundtrack or scene. Keyboard and pointer scrolling belong to the scroll region when its content overflows. The outer card animates separately, and the inner region gains a muted scrollbar and a keyboard tab stop only after settling and only if content exceeds its height. The static transcript remains available.

The desktop and mobile browser checks use emulation. They cover keyboard focus, dialog naming, escape, touch and reduced motion. They do not include physical devices or a live screen-reader session. The narrowest portrait view keeps the upper subjects in frame, so peripheral parts of the landscape and character silhouettes can still be cropped.

## Rendering and delivery

The release and reverse-restoration rules, three-image preparation limit, single rendering loop and deferred audio loading remain in place. The existing mobile demon asset is 117,316 bytes, with a 1349 × 659 decoded surface of roughly 3.39 MiB at four bytes per pixel. The chapter loader releases its active source when the storm chapter leaves the retention window. Balanced mobile still uses the lightweight shading and fog treatment.

The Android-profile sample used headless Chromium and CDP. Peak concurrent artwork decodes were 3 before and after, and both runs reported one engine loop. Chapter IV held 23 active image sources after the change compared with 22 before. Chapter VI returned to 16, and reverse navigation restored the demon source in Chapter IV. Sampled Chapter IV frame intervals were 17.6 ms before and 17.7 ms after at the median, with a 50.5 ms and 50.1 ms p95 respectively. CDP reported a collected JavaScript heap range of 13.1–14.1 MiB before and 8.2–9.4 MiB after across opening, IV, VI and reverse stops. The runs used local development fixtures and a shared test host. These snapshots describe the JavaScript heap and frame sample, while decoded-image and GPU memory remain outside that measurement.

## Automated checks

- Vitest passed all 51 frontend tests. ESLint and `git diff --check` passed.
- Laravel passed 13 tests with 68 assertions.
- Both production feature-flag configurations passed the build checks and both Playwright smoke tests. The canonical artwork and lazy Phaser chunk checks passed.
- The focused Chromium and mobile WebKit run passed 24 tests covering navigation, resize, overflow, touch and renderer lifecycle. The progressive artwork test verified release on departure from Chapter IV and restoration on reverse. The final reader check passed in desktop Chromium, WebKit and Firefox and in Android and iPhone emulation. The desktop opening sweep passed in Chromium and WebKit on the final serial run. The serial run also passed the Firefox audio checks and the remaining Firefox, WebKit and Chromium gameplay checks.
- The initial full Playwright run completed with 156 passes, 46 configured skips and 16 failures. It started before the final reader fixes. Twelve of those cases passed focused reruns on the finished branch. The remaining four cases reproduced on the untouched baseline, including three Chromium WebGL recovery cases and one Chromium sword-draw timing case.
