# Mobile experience

The cinematic uses separate phone and tablet profiles. The mobile DOM renderer uses lighter WebP artwork and a limited set of resident layers. Artwork is prepared around the active chapter and released as the story advances. These constraints reduce decoded image memory and graphics work when a browser is sharing resources with other apps or tabs.

The game uses a landscape layout on phones. A portrait prompt asks the player to rotate for active gameplay. Touch controls provide left and right movement, jump, dash, attack, throw and defend, with a separate pause button. Gesture handling is scoped to active gameplay so browser panning and zooming do not interfere with the controls. Codex and victory panels retain their own scrolling and fit around safe areas.

Fullscreen depends on the browser and device. The app uses a viewport-filling presentation when native fullscreen is unavailable. Orientation and visibility changes update layout and input state without starting a second game. The cinematic resources are released for gameplay and the Phaser canvas, audio and listeners are disposed when leaving the game route.

Browser emulation can check layout, rotation and input. Hardware Safari is needed to verify device-specific fullscreen behavior, audio unlocking and rendering under real memory pressure. See [Testing](testing.md).
