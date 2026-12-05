# Samurai Greg and the Quest for the Golden Résumé

## Gregory W. Rzeczko — Principal Software Architect & Engineer

[![Samurai Greg in the fullscreen platformer with the keyboard controls toolbar](docs/screenshots/desktop-fullscreen-gameplay.webp)](https://rzeczko.com)

Samurai Greg turns a professional résumé into a seven-chapter cinematic adventure and a playable samurai platformer. The story follows Gregory’s path from Connecticut through New York City to Nashville. The game turns that career into environments to explore and 18 collectible Codices to read.

[**Explore the live experience**](https://rzeczko.com) · [Read the professional résumé](https://rzeczko.com/resume) · [View the Hall of Fame](https://rzeczko.com/hall-of-fame)

## The experience

**Read the story.** Move through layered, illustrated environments by scrolling, swiping or choosing a chapter. Open any chapter’s folio to read the full text. The Golden Résumé reveal and Draw Your Sword sequence lead into the game.

**Play the résumé.** Jump, dash and fight through career-themed environments. Recover Codices covering education, technologies, work and achievements. Defeat the Demon Samurai and enter the Golden Gate to reclaim the Golden Résumé.

**Finish the quest.** The victory folio shows the recovered Codices and completion time. Eligible players can record a time in the Hall of Fame. The folio also offers résumé downloads, sharing and replay.

**Play on desktop or mobile.** Desktop has a keyboard guide, a Controls overlay and a fullscreen toggle. Phones use lighter cinematic artwork and landscape gameplay with touch controls. Reduced-motion settings and a readable story transcript make the narrative accessible through another path.

## Selected screenshots

| Gameplay | Portfolio and results |
| --- | --- |
| ![The quest briefing and desktop keyboard guide](docs/screenshots/game-briefing.webp) **Quest briefing** | ![Gregory Rzeczko’s professional résumé folio](docs/screenshots/professional-resume.webp) **Professional résumé** |
| ![A recovered Codex open above the game scene](docs/screenshots/recovered-codex.webp) **Recovered Codex** | ![Hall of Fame with a ranked podium populated by sample players](docs/screenshots/hall-of-fame.webp) **Hall of Fame** |
| ![Samurai Greg facing the Demon Samurai in the arena](docs/screenshots/demon-samurai.webp) **Demon Samurai encounter** | ![Landscape phone layout with touch controls around the game](docs/screenshots/mobile-landscape-gameplay.webp) **Mobile gameplay** |

[Browse the screenshot gallery](docs/screenshots/README.md) · [Read about all seven cinematic chapters](docs/cinematic-experience.md)

## Technology and architecture

| Layer | Locked versions |
| --- | --- |
| Portfolio and UI | React 19.2.6, React Router 7.15.1, Tailwind CSS 4.3.0 |
| Cinematic | JavaScript, Canvas, WebGL and a mobile DOM renderer |
| Game | Phaser 4.1.0 |
| API | Laravel 13.11.1 on PHP, with SQLite for local setup |
| Build and tests | Vite 8.0.13, Vitest 4.1.12, Playwright 1.58.2 |

```mermaid
flowchart LR
    visitor["Browser"] --> portfolio["React portfolio"]
    portfolio --> cinematic["Cinematic renderer"]
    portfolio -->|Lazy load| game["Phaser game"]
    cinematic -->|Quest entry| game
    portfolio -->|Contact and rankings| api["Laravel API"]
    game -->|Run lifecycle through React| api
    api --> rankings["Ranked run database"]
    api --> mail["Contact mail"]
```

React manages the cinematic-to-game handoff and the interface around Phaser. Laravel validates ranked runs, serves public standings and delivers contact mail. The frontend build emits page-specific HTML for sharing, indexing and reading without JavaScript. [Architecture guide](docs/architecture.md)

## Run locally

The current public checkout includes the inputs used by the frontend build. Use Node.js 22.13 or newer in the Node 22 line. From the repository root:

```sh
cd frontend
npm ci
cp .env.example .env
VITE_PARALLAX_INTRO=true npm run dev -- --host 127.0.0.1
```

Open `http://127.0.0.1:5173`. The cinematic and core game work on their own. For the API, follow the [Laravel setup](docs/local-development.md#laravel-api) with PHP 8.4+, Composer and local SQLite.

Run frontend unit tests with `npm test`, browser regressions with `npm run test:e2e`, and Laravel tests with `php artisan test` in `backend/`. [Testing guide](docs/testing.md)

## Press & Recognition

Phaser News featured the project on July 17, 2026, covering how the platformer turns career milestones into a playable résumé. [Read the Phaser News feature](https://www.phaser.io/news/2026/07/samurai-greg-phaser-resume-game)

## Credits and licensing

Concept, engineering, design direction, résumé content and world-building by Gregory W. Rzeczko. Third-party art and fonts carry their own terms. See [Credits and third-party notices](THIRD_PARTY_NOTICES.md).

## Documentation

[Documentation index](docs/README.md) · [Gameplay controls](docs/gameplay.md#keyboard-controls) · [Mobile experience](docs/mobile-experience.md) · [Security reporting](SECURITY.md)
