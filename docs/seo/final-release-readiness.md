# Rzeczko.com release readiness

**Candidate ready for branch review. Hold production release.** The founder verified fullscreen rotation, separate Jump and Pause controls, and a return to inline play with progress intact on the affected iPhone. The complete ranked physical run was deferred on December 3, 2026. The HTTP apex redirect and the Firefox and software-WebGL findings below still need resolution or explicit acceptance before final founder approval. A merge to `main` triggers SiteGround deployment.

The Phase 2 runtime at `e498e8648d188611b5c6457da3a8d4b1a4047ed9` was merged in PR #25 as `a224772cc0a593b975c194b4ed6f1809703539f5`. SiteGround deployment run 87 succeeded, and live résumé HTML matched the approved local build byte for byte. The release candidate branch is `feat/full-site-seo-optimization`. The remote ref was absent before the final branch push, and the checked remote `main` still pointed to the Phase 2 merge. The production workflow’s push trigger is scoped to `main`. [Merged PR](https://github.com/grzeczko/samurai-greg/pull/25), [SiteGround deployment run](https://github.com/grzeczko/samurai-greg/actions/runs/47040945649)

The final tested code commit is `e8353abfe7e913d6f7e521b6175be97fb95671ad`. The Chromium replay fixture was verified separately at `199c97e7d096805c7dc30786a97edd5d9ed45493`. The report and evidence follow the tested code commit.

## Performance and SEO

The approved Phase 2 mobile medians use three fresh Chromium Lighthouse 13.7.0 profiles per route, identical Apache compression and simulated mobile throttling. LCP, FCP and CLS are lab metrics. Production field data and real-device acceptance are tracked separately. [Phase 2 performance artifacts](evidence/phase-2/measurements.json)

| Indexable route | Approved FCP | Approved LCP | Lighthouse SEO |
|---|---:|---:|---:|
| Cinematic homepage | 1.92 s | 3.65 s | 100 |
| Professional résumé | 0.91 s | 0.91 s | 100 |
| Press & Recognition | 1.91 s | 1.91 s | 100 |
| Hall of Fame | 1.88 s | 1.88 s | 100 |
| Contact | 0.91 s | 0.91 s | 100 |

Hall of Fame CLS was **0.000**. The matched homepage baseline was 0.91 s FCP and 5.94 s LCP. Observed browser FCP varied widely on the old build (95, 954 and 143 ms) and clustered at 552, 543 and 439 ms on the approved build. Matched trace timing points to delayed initial content rendering. The root route waits behind a null Suspense fallback for the lazy cinematic shell while the opening assets and renderer are discovered sooner. In representative traces, the main stylesheet accounted for similar render-blocking time (306 vs. 311 ms estimated), and the unchanged Cinzel face started at 122 ms in the baseline trace and 529 ms in the candidate trace. Lighthouse estimated zero font-display savings on both. The font request followed discovery of the content that uses it. The smaller Inter and Cormorant subsets arrived after the first contentful paint in those runs. The optional opening overlay delay was removed on mobile. The largest artwork request was discovered earlier, while elapsed time between artwork availability and final paint grew. The largest element selected by Lighthouse changed between samples. [Phase 2 trace analysis](core-web-vitals-optimization.md#observed-browser-trace-subparts)

Phase 3 repeated Lighthouse SEO at 100 on every route. The four standalone rechecks were 0.91 s LCP on résumé, 1.88 s on Press, 1.88 s on Hall of Fame and 0.91 s on Contact. Hall of Fame still measured 0.000 CLS. Three interleaved mobile probes tested each homepage variant on the same Apache configuration while the browser suite shared the host.

| Homepage variant | Median modeled FCP | Median observed FCP | Median modeled LCP |
|---|---:|---:|---:|
| Approved build | 1.24 s | 617 ms | 3.34 s |
| Mobile opening image hints removed | 1.90 s | 563 ms | 4.23 s |
| Root-only eager shell with original hints | 0.91 s | 336 ms | 3.16 s |

Resolving the homepage module before the first React render produced earlier meaningful paint with the same artwork hints. The image-hints control worsened modeled LCP. Those results distinguish startup rendering and resource discovery from a font or global CSS regression. The eager variant still requires verification on real iPhone memory and lifecycle behavior and across navigation. Release retains the approved implementation and its complete physical-device test target. [Phase 3 Lighthouse samples](evidence/phase-3/lighthouse-verification.json)

Three fresh mobile measurements per route on the exact fullscreen candidate produced the following medians.

| Indexable route | Final FCP | Final LCP | Final CLS | Lighthouse SEO |
|---|---:|---:|---:|---:|
| Cinematic homepage | 1.93 s | 3.59 s | 0.001 | 100 |
| Professional résumé | 0.90 s | 0.90 s | 0.075 | 100 |
| Press & Recognition | 0.90 s | 1.88 s | 0.000 | 100 |
| Hall of Fame | 0.90 s | 1.95 s | 0.000 | 100 |
| Contact | 0.90 s | 0.90 s | 0.001 | 100 |

Hall of Fame LCP was about 0.07 s above the approved 1.88 s in this local run sample. The intermediate candidate measured 1.88 s using the same isolated Laravel endpoint, with the same margin containment. The evidence records both samples. [Final Lighthouse measurements](evidence/phase-3/lighthouse-verification.json)

Hall of Fame retesting reproduced a 0.022 shift on an empty archive in the deployed layout. The rankings’ 40 px top margin collapsed through the archive wrapper once the loading state was replaced. Delaying the Cinzel font changed the heading width while the hero height stayed fixed. The fix contains that margin inside the archive wrapper. The delayed-response regression reproduces a 40 px movement on the deployed build and verifies a stable wrapper on the candidate.

The December 3 release-preparation rerun passed all 13 production-shaped Apache checks, 63 Vitest tests, and 19 Laravel tests with 184 assertions. The production checks cover source metadata and structured data, canonical URLs, the five sitemap URLs, robots discovery, crawlable navigation, the résumé without JavaScript, the seven-chapter transcript, PDF and DOCX downloads, genuine 404s, both game entry paths with iPhone fullscreen rotation, and stable initial rankings. The Laravel tests cover public Hall of Fame location, encryption of newly recorded IP addresses, omission of private IP fields from score responses, and preservation of existing winner data during migration. [Production checks](../../frontend/e2e-production/seo.spec.js), [Hall of Fame feature tests](../../backend/tests/Feature/HighScoreApiTest.php)

To recheck the built site, run from `frontend` with `SEO_APACHE_BASE_URL` pointing at Apache serving the production build:

```bash
VITE_PARALLAX_INTRO=true SEO_APACHE_BASE_URL=http://127.0.0.1:8777 \
  npx playwright test -c playwright.production.config.js --workers=1
```

## Browser and game verification

The required 355-case matrix ran against the Phase 2 runtime with the evolving Phase 3 test fixtures. The later mobile layout fix was retested separately against the production build and the affected mobile flows. The ledger retains both phases’ broad results, the reruns and the actual Playwright annotation for each of the 97 skipped cases. [355-case browser ledger](evidence/phase-3/browser-matrix.csv)

| Project | Phase 3 broad pass | Broad fail | Skipped |
|---|---:|---:|---:|
| Desktop Chromium | 74 | 3 | 13 |
| Chromium SwiftShader | 0 | 3 | 0 |
| Desktop WebKit | 63 | 3 | 24 |
| Firefox | 20 | 8 | 14 |
| iPhone-profile WebKit | 60 | 0 | 30 |
| Android-profile Chromium | 24 | 0 | 16 |
| **Total** | **241** | **17** | **97** |

The 97 skips are outside the pass count. The profile restrictions cover desktop input and layout, phone touch and orientation, selection of the codex layouts across projects, and Chromium-only CDP, Web Audio and forced WebGL instrumentation. Orientation, touch controls and gameplay are covered independently of physical fullscreen. Native mobile fullscreen, device audio and platform-specific sharing still require a real device or client. The dedicated iPad-profile case is covered in the iPhone WebKit project and remains emulated.

Reconciliation after the December 3 recheck yields **251 passes** (222 confirmed passes and 29 passed on rerun), **1 repeatable suite failure**, **6 environment limitations**, and **97 skipped**. The rerun column preserves intermittent outcomes. A software-rendering limitation is tracked separately from the hardware equivalent.

The desktop safe-area rechecks hit the 90-second automation limit while opening sequential viewport pages, before the failing runs produced a geometric assertion. Five of the six outstanding Firefox cases passed unchanged on December 3, including cinematic-entry boss endurance, crossfade handoff and three chapter-navigation checks. The repeatable failure occurs at 375 × 667 in the Firefox desktop viewport-resize test. The blade and ink slash are outside the required bounds, while the tip and trail pass. Treat this as a narrow visual regression risk with an unverified production impact. The earlier production Firefox comparison reached Chapter VII twice on both builds. Cold loader readiness was 1.71 and 1.77 s before Phase 2 and 1.66 and 1.79 s on the Phase 3 build. The software artwork failure and a Chromium katana timing failure also appeared in the Phase 2 baseline.

After the fullscreen change, four focused iPhone-profile WebKit checks passed for title controls, returning to the portfolio, quest-departure confirmation, and game cleanup. Those rechecks cover the initial fullscreen implementation’s interference with inline quest options after X. The final layout shows those options above the embedded frame again. Three additional final-build WebKit checks passed for direct and cinematic boss endurance, replay and a mocked ranked handoff.

### Direct-entry Play Again

Phase 2’s two failed Chromium traces both reached a new active run after Play Again. In one, the scripted collector left the avatar beside live pickups and grabbed the next codex before the fixture read `collectibles[0]`. In the other, the fixture found a hittable boss and positioned the avatar, then crossed separate automation calls to focus and press the attack key. The second run kept simulating and the expected health decrement was missed. A follow-up broad-load run stalled between scripted health checks. The Phase 3 fixture parks the avatar at the starting checkpoint between codices and allows one swing in the frame that consumes each real keyboard or touch input. Health, contact, gate activation, traversal and completion are checked against live game state. The final Chromium fixture passed twice in a row with two full runs per page.

`GameContainer` clears the completion UI, score form and session state before stopping Level 1 and returning the existing Phaser instance to TitleScene. The rendered Play Again control remains disabled during an outstanding submission. Level 1 restarts the timer, creates new characters and restores codices and gate flags. Scene shutdown releases event subscriptions and inputs, and the game container owns renderer and audio cleanup on unmount. The replay test checks the same Phaser instance, new player and boss objects, reset timer, all 18 codices, full boss HP and all six gate counters at zero. It verifies both runs from entry through completion, with equal texture and physics-body counts before the second boss approach. The forced-context test separately covers the rendering lifecycle. [Replay regression test](../../frontend/e2e/boss-endurance.spec.js)

### Forced WebGL recovery

CDP identified Apple M4/Metal as the hardware backend and ANGLE/SwiftShader as the software backend. In a minimal test both backends emitted real loss and restoration events for DOM canvas and OffscreenCanvas and ended with a live context. Default bundled headless Chromium reported WebGL disabled and verified the natural DOM artwork fallback. All three dedicated hardware checks passed twice. The Phaser check verified loop suspension, a frozen score and timer during the outage, continued pause in a hidden tab after restoration, and resumed timing after foregrounding. The software checks use the actual context-loss events and wait for the browser’s restoration interval. The application-level SwiftShader cases still hit early renderer/actionability timeouts and automation connection failures. Phaser did emit loss and restore events during the broad run, but complete software recovery coverage remains unresolved. Keep that environment limitation separate from the hardware result.

### Short iPhone landscape entry

Physical Safari fetched the game after the cinematic opening. The founder reported they could not start because the game frame had shrunk. Playwright reproduced a clipped, undersized Begin Journey button in the deployed artifact on both entry paths at 844 × 280 CSS pixels. Before the fix the panel clipped at roughly y=395 while the button occupied y=405–437 in the initial geometry probe. Automation could scroll hidden overflow when clicking by locator, which masked the physical touch failure. The new production regression tests verify the actual touch hit target, viewport bounds and a 44 px target before tapping coordinates and checking that gameplay controls appear.

The compact landscape briefing keeps Begin Journey in its own row and scrolls the briefing above it. On the first patch the founder reached play, reported a short canvas and overlapping Pause and Jump, and requested fullscreen on rotation. On the final build landscape rotation brings up a fixed game view over Safari’s visual viewport. The X returns to the embedded game with the same Phaser canvas and progress. Fullscreen can be reopened from the embedded game. Pause has a 44 px target away from the right-side controls, which respect the phone’s safe areas. The production checks exercise both entry paths, displayed canvas bounds, Pause interaction and closing and reopening a paused run. The fullscreen view avoids depending on a transient user gesture during the orientation event. [Mobile entry regression tests](../../frontend/e2e-production/mobile-quest-entry.spec.js), [Fullscreen user activation](https://developer.mozilla.org/en-US/docs/Web/API/Element/requestFullscreen), [WebKit iPhone fullscreen tracking](https://bugs.webkit.org/show_bug.cgi?id=328773)

## Physical acceptance

The private diagnostic build was staged for the paired physical iPhone 14 and opened in Safari through CoreDevice. The initial build recorded Chapter VII artwork, chapter audio range requests, and the Phaser bundle. The first patch restored physical game entry. Live diagnostics recorded Level 1 in WebGL, active physics and movement, and a running audio context at 844 × 390 CSS pixels. The final fullscreen build recorded rotation from portrait to landscape and active Level 1 movement on the phone at 844 × 280 CSS pixels. It embeds the tested code commit and source fingerprint `129ed7079e0568d3018f6e73e95fd30993ac61551e300dbbfc58126667a60600`. The ranked companion binds to a private LAN address and proxies only to a fresh SQLite Laravel database. Its contact endpoint is blocked. The diagnostic build streams selected checkpoints with `&gateCapture=1` and keeps trace export available. The rankable build uses same-origin score APIs and keeps test records off production.

The founder deferred the complete ranked playthrough for now. The exact runtime candidate is ready at `http://10.0.0.74:8784/` on the same Wi-Fi. Apache serves the normal production build and proxies the relative `/api/high-scores` endpoint to the loopback Laravel instance. The isolated SQLite archive and run-session table were both empty at release preparation. The iPhone-profile WebKit results are emulated results. The physical fullscreen acceptance is recorded separately below.

| Required iPhone checkpoint | Phase 3 outcome |
|---|---|
| Cinematic opening / Draw Your Sword, with audio enabled | Physical artwork, audio asset transfer and initial entry defect verified. The startup patch reached Level 1 with live physics and a running audio context. |
| Direct Play Game, with audio disabled | Pending |
| 18 codices, Demon Samurai, Golden Gate and Golden Résumé | Deferred on the physical phone. Both entry paths passed the complete iPhone-profile WebKit fight and gate checks. |
| Resume Quest Complete, local Hall of Fame score, Play Again | Deferred on the physical phone. WebKit passed completion, the mocked ranked handoff, and same-page Play Again. Laravel passed genuine database-backed submission and privacy tests. |
| Automatic fullscreen on rotation, X, and separate Jump/Pause on the final build | Founder confirmed this check passed on the affected iPhone on December 3. It also passed both built-site entry tests in iPhone-profile WebKit. |

Launch the static instrumented build from a fresh output directory on the approved branch. Substitute the current private IPv4 interface, port and iPhone address. Keep trace logs outside the served tree. [Diagnostic tooling](../../frontend/tools/prepare-quest-diagnostics.py)

```bash
python3 frontend/tools/prepare-quest-diagnostics.py /tmp/rzeczko-device-qa --candidate-only --baseline HEAD
python3 frontend/tools/serve-quest-diagnostics.py serve /tmp/rzeczko-device-qa/candidate \
  --interface 10.0.0.74/24 --port 8792 --diagnostic-log /tmp/rzeczko-iphone-checkpoints.jsonl
```

For the ranked pass, use an ordinary production build with `VITE_HIGH_SCORES_API_URL=/api/high-scores`, no production credentials, and a private Apache virtual host. Proxy `/api/high-scores` to local Laravel with a fresh SQLite file and a local `APP_KEY`. Block `/api/contact` and other API paths. Verify the local rankings are initially empty. Record the test score and compare its unique run session, completion time and `18/18` count. Check that selecting Play Again starts a fresh run and that its score form has no previous record state. Never submit test scores to the production leaderboard.

Use the test name `iPhone Release QA` and location `Test Dojo` on the private ranked build. Verify the completion screen, accepted score, and location text in the isolated Hall of Fame. In SQLite, confirm one score linked to a session with `18/18` codices and non-null `boss_defeated_at` and `quest_completed_at`. Confirm a second session starts after Play Again and Begin Journey, without reloading the page. Query the private archive for the test row and check the corresponding production archive for its absence using a read-only request. Keep the SQLite file and run logs outside the served web root.

## SiteGround verification

The December 3 read-only recheck found that both www variants returned 301 to HTTPS apex and preserved the path and query string at `/resume?qa=redirect`. HTTPS apex returned 200. Plain HTTP apex at the same path still returned **200**. Live robots listed the sitemap, and the sitemap contained exactly five canonical URLs. In the December 2 sample, the homepage, sitemap and robots returned gzip responses. A random path, `/intro-preview` and `/__quest/trace` returned 404. A request with `questDiagnostics=1` returned the public homepage with `X-Robots-Tag: noindex`. The sampled CSS, JS, manifest, JPEG and downloads returned the expected MIME types. [SiteGround HTTPS Enforce](https://www.siteground.com/kb/how-do-i-enforce-https), [SiteGround NGINX Direct Delivery](https://www.siteground.com/tutorials/supercacher/nginx-direct-delivery)

The December 3 live chronicle returned two winners with saved locations. Both exact location strings rendered on the public Hall of Fame. The chronicle and top-25 API responses omitted `ip_address`, `ip_hash`, and `user_agent_hash`. The top-25 response contained two recorded runs and placeholders. The Laravel verification checked encrypted IP storage and its exclusion from serialization on a local database. The production check used public read-only requests.

With authorization, verify certificates for apex and www in Site Tools → Security → SSL Manager and enable the apex domain in Security → HTTPS Enforce. Preserve the existing canonical hostname rule and query string. In Speed → Caching, confirm static delivery and purge any old HTML, sitemap or crawler cards after deployment. For fingerprinted assets expect a long public cache lifetime and verify HTML can revalidate. Confirm that rank/session mutation responses are never served from shared cache. Check HTTPS responses for `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, a deliberate referrer policy and the intended framing policy. If adding or enforcing a Content Security Policy, validate the initial inline route preload script, reCAPTCHA and the contact form against it first.

Run these checks from a host outside SiteGround. Replace the paths only if the rendered HTML changes.

```bash
for origin in http://rzeczko.com http://www.rzeczko.com https://www.rzeczko.com; do
  curl -sS -o /dev/null -D - "$origin/resume?qa=redirect"
  curl -sSL --max-redirs 3 -o /dev/null -w '%{http_code} %{url_effective}\n' "$origin/resume?qa=redirect"
done

base=https://rzeczko.com
for site_path in / /resume /press /hall-of-fame /contact /sitemap.xml /robots.txt \
  /site.webmanifest /samurai-greg-social.jpg /phase-3-missing /intro-preview \
  /__quest/trace /resume-review.local /chapter-vii-cta.local '/?questDiagnostics=1'; do
  curl -sS --compressed -o /dev/null -D - "$base$site_path"
done

curl -fsS "$base/robots.txt"
curl -fsS "$base/sitemap.xml" | xmllint --noout -
html=$(curl -fsS "$base/resume")
for asset in $(printf '%s\n' "$html" | rg -o '/assets/[^" ]+\.(js|css|pdf|docx)' | sort -u); do
  curl -sS --compressed -o /dev/null -D - "$base$asset"
done
curl -fsS "$base/api/high-scores" | jq -e \
  '(.scores | type == "array") and ([.. | objects | keys[] | select(test("^(ip_address|ip_hash|user_agent_hash)$"))] | length == 0)'
```

Require 301 or 308 redirects to the matching apex HTTPS route. Expect canonical HTTPS pages and files to return 200, missing and private routes to return 404, and `?questDiagnostics=1` to remain inert in the release bundle with `X-Robots-Tag: noindex`. Check HTTP `Content-Encoding` with compression accepted, JavaScript and CSS MIME, the social JPEG, XML, plain text, PDF and DOCX MIME, and cache headers. Verify the score endpoint from a public client and use a known consented location row when available.

Check production workflow secrets without printing their contents. `FRONTEND_ENV_FILE` should enable the cinematic intro, target the canonical same-origin API, and use the production reCAPTCHA site key. `LARAVEL_ENV_FILE` must configure `APP_ENV=production`, `APP_DEBUG=false`, `APP_URL=https://rzeczko.com`, the existing persistent database and `APP_KEY`, the matching reCAPTCHA secret and configured mail transport. Retain `APP_KEY` for encrypted submissions and session verification.

## External sign-off

| Service | Verification | Access needed |
|---|---|---|
| Google Search Console | Verify the domain property, submit `/sitemap.xml`, live inspect the five URLs and compare declared and reported canonicals when indexed. Check the missing path returns 404. | Public candidate and verified account. [URL Inspection](https://support.google.com/webmasters/answer/9012289/) |
| Google Rich Results Test | Test the résumé’s `ProfilePage` markup and review supported items and errors. Use Code mode before deployment if accessible. | Public URL for URL mode. Code mode uses supplied HTML. [Rich Results Test](https://search.google.com/test/rich-results) |
| Bing Webmaster Tools | Submit the sitemap, live inspect all five URLs, and review markup and crawl results. | Public candidate and verified account. [Bing URL Inspection](https://www.bing.com/webmasters/help/url-inspection-55a30305) |
| LinkedIn Post Inspector | Inspect the homepage, résumé, Press and Hall of Fame previews. Confirm current titles and card images. | Public URL and LinkedIn sign-in. [Post Inspector](https://www.linkedin.com/post-inspector/) |
| Facebook Sharing Debugger | Inspect each social card and request a fresh scrape if the old image is cached. | Public URL and Meta sign-in. [Sharing Debugger](https://developers.facebook.com/tools/debug/) |
| X | Preview URLs in an unpublished compose draft and verify the large-image cards when rendered. | Public URL and signed-in X client. |
| WhatsApp | Paste each URL in a private compose field and inspect the title and thumbnail before sending. | Public URL and a signed-in app. |
| PageSpeed Insights | Run mobile checks for all five URLs, checking HTTPS redirects and card route availability before measuring. Record lab results and CrUX separately when field data is available. | Public URL. [PageSpeed Insights](https://pagespeed.web.dev/) |

No external service is signed off for this candidate. Capture results against the released URL once the owner can authenticate where required.

## Deployment, migration and rollback

1. Obtain founder approval and record the last successful production workflow SHA. In Site Tools → Security → Backups, take and verify a pre-deploy backup of the database and deployed files. Confirm a database restore is available and record its timestamp. For SQLite, take a consistent database backup using `sqlite3 "$DB_DATABASE" ".backup '/private/path/pre-release.sqlite'"` outside the web root. For MySQL, take an equivalent protected SiteGround or `mysqldump --single-transaction` backup without putting credentials in the command.
2. From `"$SITE_ROOT/backend"` on SiteGround, run `php artisan migrate:status` before release. The candidate adds no migrations versus production `main`. The verification schema depends on `2026_12_02_000001_add_quest_completion_to_high_scores` and `2026_12_02_000002_add_ip_address_to_high_scores`. The first adds the completion timestamp and unique nullable run-session reference. The second ensures a nullable column for encrypted submission IPs. All seven migrations are present in the isolated SQLite acceptance database. The last successful production deployment logged “Nothing to migrate” in its backend release step. [Production deployment job](https://github.com/grzeczko/samurai-greg/actions/runs/47040945649/job/144028827632)
3. Review the candidate on the feature branch. Merge only after final founder approval and the release gates above. Watch the `Deploy to SiteGround` workflow for the corresponding `main` SHA. It builds the frontend, synchronizes the web root and backend, retains the persistent database/storage, and runs `php artisan migrate --force` and the application cache steps. Verify `php artisan migrate:status` afterwards. [Deployment workflow](../../.github/workflows/deploy-siteground.yml)
4. Run the hosting commands above, then smoke both game entry paths, audio on and off, the four standalone pages, résumé downloads, a genuine 404, and contact/reCAPTCHA with an authorized test submission. Verify public leaderboard and its location presentation against the privacy boundary. Use isolated staging for full ranked submission and replay. Use a production write only if authorized. Run the external checks and capture results with the deployed SHA.
5. If the deploy or smoke fails, restore the previously recorded application revision using the workflow at a branch or tag pointing to the last successful deployment SHA. The verified fallback for the proposed Phase 3 release is currently `a224772cc0a593b975c194b4ed6f1809703539f5`. In GitHub Actions choose **Deploy to SiteGround → Run workflow** and select that approved rollback ref, or run `gh workflow run deploy-siteground.yml --ref "$ROLLBACK_REF"` from the authenticated repo. If there is no available rollback ref, use an approved revert on `main` to trigger redeployment. Purge stale caches and rerun the smoke tests. Preserve the current database unless reversing schema or data is explicitly required. If a database restore is essential, pause writes and use the protected backup with owner approval after assessing writes since the snapshot.
