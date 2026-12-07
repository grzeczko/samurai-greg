# Testing

| Layer | Working directory | Command |
| --- | --- | --- |
| Frontend unit | `frontend/` | `npm test` |
| Laravel unit and API feature | `backend/` | `php artisan test` |
| Browser regression | `frontend/` | `npm run test:e2e` |
| Production asset and lazy-chunk verification | `frontend/` | `VITE_PARALLAX_INTRO=true node tools/verify-parallax-build.mjs` |

Use the [local setup](local-development.md) first. Install browser binaries with `npx playwright install chromium firefox webkit` in `frontend/`. The Playwright configuration starts a local Vite server with the cinematic enabled. Where needed, browser tests intercept API traffic or target an isolated local API. The Laravel test configuration uses SQLite in memory, an array mailer and a blank database URL. Run the suite without production environment overrides.

Browser regressions cover chapter navigation, audio, transition into gameplay, fullscreen and input, Codices, boss lifecycle, victory, Hall of Fame registration and replay. Mobile projects exercise representative phone sizes, touch input and both orientations. For device checks, use an isolated preview and verify the landscape prompt, canvas resize, pause/resume, background-tab recovery and registration with synthetic data.

Run `npm run test:e2e -- hall-of-fame.spec.js --project=chromium --project=mobile-webkit` for the device filter, podium, Chronicle, loading and stale-response checks. The iPhone project checks portrait and landscape layout. Set `VICTORY_SQLITE_TESTS=1` and run `victory-leaderboard-refresh.spec.js` with those projects to exercise the full registration and refresh flow against a disposable SQLite database. The latter requires PHP, SQLite and the backend dependencies.

Build with the cinematic enabled before running the production asset check. It verifies canonical artwork, game code splitting and the absence of development instrumentation in the bundle.
