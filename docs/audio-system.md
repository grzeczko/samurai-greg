# Audio system

The cinematic controller streams chapter music through up to two HTML media elements so cues can crossfade. On browsers that control media volume at the system level, it swaps cues on one element. A separate, lazily created Web Audio context decodes and plays the sword draw, strike and atmospheric cues. The animation landmarks still determine when effects start and stop. The controller pauses streams and stops effects when the stage loses ownership or the page becomes hidden.

Phaser preloads and decodes the game cues with its sound manager. The integrated game owns one context per mounted Phaser instance. Begin Journey authorizes it in the original click or tap, before scene loading and mobile rotation finish. The audio manager applies the existing music, effects, ambient and UI volume mix. The gameplay scene manages the normal and boss music in one slot. The optional legacy title scene has its own slot and fades its cue before handing off to gameplay. Phaser's host pauses the game and its loops when the game loses ownership. It keeps the existing exceptions for codex and victory audio while those screens own the game.

## Shared preference

Both controls use `samurai-greg-audio` in local storage. Each deliberate toggle updates the preference for both controls, their accessible states and other tabs. The game retains its own volume sliders. The first visit still opens with a silent cinematic and allows the first trusted game start to enable sound for the current document. A deliberate toggle persists across visits. If storage is unavailable, the choice lasts for the current document.

| Saved data | Effective choice |
| --- | --- |
| Valid shared choice | Use the shared choice |
| Either legacy control explicitly muted | Off |
| At least one legacy control enabled, with no explicit mute | On |
| No valid legacy choice | Use the first-visit behavior |

The game migration reads the former `muted` and `musicEnabled` flags and falls back to the old title key when there is no usable game record. The former combination of `muted: false` and `musicEnabled: false` is neutral because saving a volume slider could write that pair before any audio choice. Migration saves the result under the shared key and preserves the mix data.

Turning audio off stops cinematic streams and effects immediately, mutes Phaser's output, and discards pending game one-shots. Scene-owned music can resume if the player enables it again while that cue still applies. A superseded media or context request cannot restart an old cue. On Replay Intro, the cinematic can authorize its media elements while the replay activation is still trusted, even if fullscreen exit delays the visual return. On mobile, the returning controller receives those elements when the cinematic remounts. A saved On choice remains reflected in both controls when browser media policy temporarily blocks playback. The next trusted interaction within the active experience can resume it.

Each explicit cinematic or Phaser toggle emits one `audio_toggle` event through the existing consent-aware analytics service. Loading, migration, replay, visibility changes and propagation between controls emit no toggle event.

## Local verification

Run `npm test` from `frontend` for the preference, migration, playback-controller and context tests. Run the shared playback matrix with Chromium, Firefox, WebKit, mobile Chromium and mobile WebKit. Set `VITE_ENABLE_LEGACY_GAME_INTRO=true` to rerun it with the title enabled. `VITE_GA_MOCK=true` enables checks for both granted and rejected analytics consent.

```sh
VITE_GA_MOCK=true npm run test:e2e -- shared-audio.spec.js \
  --project=chromium --project=firefox --project=webkit \
  --project=mobile-chromium --project=mobile-webkit
```

The playback test reads the cinematic media clock and PCM samples after Phaser's master output. Mobile projects use browser emulation. Verify native iOS audio interruptions and hardware volume on a physical device.

## Chromebook playback check

Phaser can report an unlocked sound manager while Web Audio is still suspended. The game now checks that the context is running before starting a cue. A failed resume or a wait longer than 900 ms brings back **Enable audio**. A new gesture can retry immediately. If the device resumes later, only the active scene can start its pending cue, and only while sound remains enabled.

1. On the affected Chromebook, note the Chrome version and whether the cinematic is audible on the live site. In DevTools under **Application → Local storage**, check only `samurai-greg-audio` and `samurai-greg-audio-settings`. Record any zero volume values, including `masterVolume`. Keep the settings intact. A local origin has separate preferences and site permissions.
2. On a trusted network, run the following from `frontend` on the development machine. Replace `LAN_IP` with that machine’s private network address.

   ```sh
   VITE_PARALLAX_INTRO=true VITE_HIGH_SCORES_API_URL=/api/high-scores npm run dev -- --host LAN_IP --port 5192 --strictPort
   ```

3. Open `http://LAN_IP:5192/?audioDebug=1` on the Chromebook. Open DevTools Console, enable **Preserve log**, and reload. Turn sound on, confirm cinematic playback, choose **Play Game**, then **Begin Journey**. Wait two seconds. Toggle game audio off and on, waiting two seconds after each change. Try **Enable audio** if shown, switch tabs and return. On a touchscreen, repeat with a tap and a mouse click.
4. Save the `[audioDebug]` lines and any surrounding media errors. Note when sound was audible. Stop Vite with Ctrl+C. The trace runs only in development and writes only to the console.

Check for `sfx-game-bgm` with a positive duration in `game:entry-ready`. Compare `gameContext`, `gameState`, `clock`, `locked`, `muted`, `mix`, `voices` and `peak` in the output samples. A suspended state or a resume error points to engine recovery or [Chrome playback policy](https://developer.chrome.com/blog/autoplay). A running clock with zero output warrants checking the mix and decoded cues. Repeated nonzero peaks mean Phaser is producing samples. If the speakers are silent, check site sound permission, [Chromebook output selection](https://support.google.com/chromebook/answer/10045949?hl=en), and any managed policies with the administrator.
