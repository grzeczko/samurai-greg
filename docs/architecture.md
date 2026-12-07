# Architecture

The frontend is a Vite-built React application. React Router owns the public portfolio pages and React manages the transition from the cinematic to the game. Build-time HTML generation supplies route metadata and readable content before JavaScript runs.

- [`frontend/src/parallax/`](../frontend/src/parallax/) contains the cinematic renderer, chapter navigation and soundtrack controller. Shared chapter copy lives in [`cinematicStory.js`](../frontend/src/data/cinematicStory.js).
- [`frontend/src/game/`](../frontend/src/game/) contains the lazy-loaded Phaser game, including scenes, player input, enemies, collectibles and the Golden Gate. The event bridge connects Phaser to React overlays for briefings, Codices, pause and victory.
- [`backend/`](../backend/) is the Laravel API for contact mail, ranked results and [analytics policy](analytics-policy.md). The policy route is private and never enters the cinematic or game initialization path. The browser presents the run and its state, while the API validates eligibility and provides authoritative results.

Cinematic and game resources have separate lifecycles. Entering gameplay releases cinematic work and audio. React owns transitions between inline and fullscreen presentations, and the active Phaser instance can be preserved across those transitions or reset to the title screen for replay.

The [standalone parallax prototype](../parallax/parallax-demo/README.md) is a development reference. The integrated app has its own renderer. The production asset pipeline and verification checks still use canonical WebP artwork from the prototype directory, alongside mobile derivatives in `frontend/public/parallax/mobile/`. The source art for the web backgrounds lives in `parallax/web-src/`.

The public checkout currently contains the required frontend inputs. A future source distribution may move some of those inputs into a separately provisioned bundle. That distribution would require the matching authorized runtime assets for a complete build.
