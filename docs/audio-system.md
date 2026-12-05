# Audio system

The cinematic soundtrack follows the active chapter, crossfading between cues as scenes change. The audio toggle lets visitors enable or mute the music. Playback depends on a user gesture and on browser media policy. If the browser suspends playback, the toggle reflects the actual playback state and offers another opportunity to enable it.

The Draw Your Sword sequence synchronizes effects with the katana animation. The cinematic audio fades or stops as the game takes over. Phaser manages game audio, including ambient and gameplay music, combat sounds, the Demon Samurai encounter and the post-boss transition. When autoplay is blocked, the game can still begin and the player can retry audio explicitly.

Browser regressions exercise mute, chapter transitions, blocked playback, visibility changes and handoff. Check on hardware when verifying iOS audio interruptions.
