# Rzeczko.com Core Web Vitals and release readiness

**Baseline source** `bfe1c0b` on `feat/full-site-seo-optimization`

**Candidate source** `c4309e5` on the same feature branch

**Previous audit** [Full site audit](full-site-seo-audit.md), [URL inventory](url-inventory.md), [Phase 1 Lighthouse evidence](evidence/lighthouse-summary.json), [desktop](evidence/desktop-chrome.webp) and [mobile](evidence/iphone-webkit.webp) screenshots

## Overview

The Phase 1 audit recorded single-run mobile LCP of 7.54 s on the cinematic homepage, 3.15 s on Press, and 3.69 s on Hall of Fame. Hall of Fame measured 0.000 CLS. Phase 2 used matched browser runs on the approved branch and candidate. The gzip-enabled pair is the main release comparison because production served compressed HTML and the frontend bundles are compressible. An uncompressed Phase 2 baseline reproduced the slower Phase 1 local serving conditions. Its medians were 7.75 s for the homepage, 3.15 s for Press, and 3.69 s for Hall of Fame. The main results below compare the same gzip-enabled profile on both revisions.

## Measurement and evidence

Lighthouse 13.7.0 navigation mode used Headless Chrome 158.0.0.0 with the default 412 × 823 emulated mobile viewport, 1.75 device pixel ratio and simulated throttling. Each Lighthouse invocation used a fresh browser profile and cleared storage. Apache used the same virtual-host settings, apart from the local origins and directories. Both sides in the main comparison used gzip on HTML, CSS, JavaScript and XML. Browser regression tests also ran on the host during part of the compressed series. The medians reduce single-run sensitivity, but this shared-host load limits fine-grained CPU comparisons.

The Hall of Fame frontend lab used its deployed, read-only API because the local production-shaped builds inherited the same endpoint. The local Laravel suite separately verified candidate API behavior. Contact used the existing reCAPTCHA integration. Its inline error on the comparison screenshot is expected for the unregistered loopback hostname. No interaction or field INP figure is reported. CrUX or real-user telemetry is required for a field percentile. [LCP subparts](https://web.dev/articles/optimize-lcp) · [PageSpeed lab and field data](https://developers.google.com/speed/docs/insights/v5/about)

### Mobile navigation medians

| Route | Perf | A11y | Best practices | SEO | LCP (s) | CLS | TBT (ms) | FCP (s) | Speed Index (s) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `/` | 78 → 88 | 100 → 100 | 100 → 100 | 100 → 100 | 5.94 → 3.65 | 0.001 → 0.000 | 52 → 56 | 0.91 → 1.92 | 2.38 → 2.57 |
| `/resume` | 99 → 99 | 100 → 100 | 100 → 100 | 100 → 100 | 0.90 → 0.91 | 0.075 → 0.075 | 0 → 2 | 0.90 → 0.91 | 0.90 → 0.91 |
| `/press` | 99 → 100 | 100 → 100 | 100 → 100 | 100 → 100 | 2.03 → 1.91 | 0.000 → 0.000 | 0 → 0 | 0.90 → 0.91 | 1.11 → 0.93 |
| `/hall-of-fame` | 98 → 100 | 100 → 100 | 100 → 100 | 100 → 100 | 2.41 → 1.88 | 0.000 → 0.000 | 2 → 0 | 0.91 → 0.91 | 1.22 → 1.09 |
| `/contact` | 98 → 99 | 100 → 100 | 100 → 100 | 100 → 100 | 0.92 → 0.91 | 0.076 → 0.077 | 101 → 42 | 0.92 → 0.91 | 1.68 → 0.91 |

| Route | JS (KiB) | Total (KiB) | Requests | Main-thread work (ms) |
|---|---:|---:|---:|---:|
| `/` | 150 → 153 | 1447 → 1115 | 26 → 31 | 3025 → 4591 |
| `/resume` | 113 → 106 | 210 → 204 | 7 → 7 | 358 → 481 |
| `/press` | 114 → 108 | 256 → 250 | 10 → 10 | 386 → 412 |
| `/hall-of-fame` | 117 → 111 | 359 → 263 | 12 → 14 | 474 → 435 |
| `/contact` | 467 → 460 | 634 → 627 | 14 → 14 | 711 → 616 |

[All runs and configuration](evidence/phase-2/measurements.json) · [Mobile screenshots](evidence/phase-2/mobile-comparison.webp) · [Desktop candidate screenshots](evidence/phase-2/desktop-candidate.webp)

The homepage met the initial 4.0 s target in all three candidate runs, with a median of 3.65 s. All standalone pages met 2.5 s. The Hall of Fame median and each candidate sample remained at 0.000 CLS. Homepage FCP moved from 0.91 to 1.92 s, Speed Index increased from 2.38 to 2.57 s, and median main-thread work increased by about 1.57 s. The opening now discovers art earlier and paints its largest artwork sooner, while the split homepage still pays for a React and CSS startup before the first paint. Shared-host load could contribute to observed main-thread differences. The first paint remains a follow-up for a quieter repeat run and a targeted app-boot investigation.

### Observed browser trace subparts

Subparts below come from the actual unthrottled browser trace of the run with median simulated LCP. They are milliseconds and sum to its observed LCP, not the simulated score in seconds above. Resource timings are inapplicable to text candidates. The underlying simulated times can be larger because Lighthouse models network throughput, round trips, and CPU slowdown.

| Route | Selected element before / after | TTFB | Resource delay | Resource duration | Render delay | Traces |
|---|---|---:|---:|---:|---:|---|
| `/` | `char_26_samurai_body.webp` / `s1_08_far_mountains.webp` | 1 → 9 | 576 → 19 | 29 → 19 | 57 → 516 | [Before](evidence/phase-2/root-before.trace.json.gz) · [After](evidence/phase-2/root-after.trace.json.gz) |
| `/resume` | `.folio-summary` text / `.folio-summary` text | 2 → 7 | — → — | — → — | 120 → 147 | [Before](evidence/phase-2/resume-before.trace.json.gz) · [After](evidence/phase-2/resume-after.trace.json.gz) |
| `/press` | `press-samurai-greg-gameplay.webp` / `press-samurai-greg-gameplay.webp` | 3 → 3 | 14 → 31 | 3 → 11 | 360 → 400 | [Before](evidence/phase-2/press-before.trace.json.gz) · [After](evidence/phase-2/press-after.trace.json.gz) |
| `/hall-of-fame` | `.chronicle-hero` background / `.chronicle-hero` background | 3 → 3 | 9 → 15 | 15 → 6 | 391 → 377 | [Before](evidence/phase-2/hall-of-fame-before.trace.json.gz) · [After](evidence/phase-2/hall-of-fame-after.trace.json.gz) |
| `/contact` | `main.contact-page > section#contact > header.contact-heading > h1#contact-heading` / Form placeholder text | 88 → 6 | — → — | — → — | 334 → 164 | [Before](evidence/phase-2/contact-before.trace.json.gz) · [After](evidence/phase-2/contact-after.trace.json.gz) |

Chrome or Perfetto can open the decompressed filtered traces. Before/after filenames refer to the gzip-enabled comparison.

- **Homepage:** The loader previously began successive opening-art transfer groups after React, the engine and CSS loaded. The identified LCP resource moved from roughly 576 ms discovery delay to 19 ms in the observed trace. Render delay is now the dominant unthrottled subpart because the visible composition still waits for initialization and its prepared layers. The selected largest layer changed between samples. Font coverage and earlier scheduling reduced modeled LCP without shrinking the approved opening artwork.
- **Press:** The thumbnail was already requested from HTML. JS initialization and late visibility of the article dominated the observed render delay. Earlier route chunk discovery and removal of the extra font sheet helped the simulated aggregate while the raw render-delay sample still varied.
- **Hall of Fame:** The hero became visible independently of the API. The compact 55.7 kB art replaced the existing 148.5 kB background on the lab viewport, and the route chunk starts earlier. The observed hero render delay still dominates the milliseconds breakdown.
- **Résumé and Contact:** The larger candidates were text. The folio rendered after the entry bundle and Cinzel styling. Contact varied between the title and an input placeholder. reCAPTCHA contributed request and CPU overhead, but the sampled visible content did not wait for form verification.

The width × height × four estimate for the 13 unique opening layers is 28.36 MiB if all are decoded and resident simultaneously. The same dimensions and renderer ownership mean the new preload hints add no independently decoded poster or texture. Encoded bytes can arrive earlier, and an on-device peak allocation measurement has yet to be collected.


## Implementation

- The build now preloads the production chunks needed for direct entry to Press and Hall of Fame. The homepage component is lazy-loaded so the four standalone pages no longer fetch its component, renderer, chapter data, Phaser, or assets belonging to the game. Existing site chrome, URLs and SEO generation remain shared.
- The homepage hints request only assets already consumed by the existing opening scene. The generated hints use the same device profile, reduced-motion and saved static-mode checks as the renderer. The existing artwork controller still owns image assignment and decoding, caps in-flight preparation at three, and releases images at the same boundaries. No poster, second stage, texture or animation loop was added. On the mobile DOM path the loading cover dissolves as soon as the first composition is ready. The desktop timing and game/audio handoff are unchanged.
- The Inter upright and Cormorant Garamond italic faces now deliver Latin subsets and separate Unicode coverage for the original faces. This keeps the variable axes, fallback repertoire and approved visual design. The ranges describe actual glyph coverage so a system-fallback character such as the loader’s Japanese mark does not force a download of the full font. Cinzel is still the existing WOFF2 with swap. Georgia stays a local platform font. No blanket font preload was added.
- Hall of Fame uses the existing temple scene at a 900 px source width on compact viewports and the existing source above 767 px. The preload matches the CSS condition. The desktop cover crop, overlay, and content geometry are unchanged. Press already used a local 48 kB WebP with intrinsic dimensions and a high-priority preload. Its measured resource was retained. Redundant CSS dependency on the broader parallax font sheet was removed.
- Contact’s existing verification scripts and résumé’s folio were outside the critical path requiring a change. The standalone-route browser budget checks first-party request count, compressed entry JS size and absence of game and cinematic resources. The mobile cinematic budget checks opening artwork bytes and rejects later chapters, Phaser or soundtrack requests before interaction. Lighthouse score and timing gates remain review evidence using repeated runs, rather than a hard single-run CI threshold.

## Hall of Fame data path

Production returned a gzip-compressed, 311-byte first page with `Cache-Control: no-cache, private` in approximately 210 ms TTFB in the read-only sample. The actual LCP is the hero background, which the browser discovers independently of the JSON response. The existing reserved initial body height prevents pending or completed leaderboard retrieval from shifting the hero.

The candidate runs two queries on chronicle page one instead of three by combining the eligible-run count and perfect-collection count in one SQL aggregate. Pagination continues using `simplePaginate(25)`, with ranking ordered by completion time, completion timestamp and ID. Later pages omit the aggregate. Both public read paths explicitly select only fields the serializer returns. IP, user-agent and other private database columns are outside that projection. Existing validation, rank ordering and winner-provided locations remain unchanged.

The schema has indexes on completion time and completion timestamp and a compound index on both. On the isolated SQLite schema, EXPLAIN used that compound index for ordered ranking and a scan for the single aggregate. Production MySQL plans and slow-query data were unavailable. At the sampled size, server-rendering the live leaderboard or caching ranked data offers no demonstrated LCP gain. If the archive grows enough to show a slow query, review an index matching the two eligibility predicates and sort columns. An application cache would need a bounded page key namespace and transaction-after-commit invalidation after a successful unique submission. Keep cached values limited to the public response contract. The candidate adds neither cross-request caching nor an index migration.

## Public hosting and owner-controlled verification

- The sampled HTTP apex and HTTPS www résumé both returned HTTP 200 directly. The candidate’s Apache rule normalizes www to HTTPS apex, but SiteGround must enforce HTTPS at the edge. In Site Tools, confirm TLS for both names and test redirects for each host/scheme, mixed path aliases, and preserved query strings after review. [SiteGround HTTPS Enforce](https://www.siteground.com/kb/force-https/)
- Public samples showed nginx, TLS/HTTP/2 on HTTPS, gzip on text, correct HTML/robots/XML/WebP/JSON MIME types, and edge cache hits on static responses. The résumé and homepage samples lacked an explicit browser `Cache-Control` lifetime. Request an immutable lifetime only for fingerprinted files and revalidation for HTML, robots and XML. Confirm CDN enrollment, origin rules and cache behavior from the owner account. Leave the private API cache policy in place, then verify fresh and repeat requests after release. If an enforced Content Security Policy is introduced, account for the build-generated opening resource-hint script as part of the policy review. [SiteGround CDN settings](https://www.siteground.com/kb/manage-cdn) · [SiteGround cache headers](https://www.siteground.com/kb/siteground-dynamic-caching-configuration)
- Use the final résumé HTML in Rich Results Test Code mode after signing in, then test the public URL after approval and deployment. In Search Console, confirm the domain property using the supplied DNS record, submit the sitemap and inspect the five pages for rendered contents and selected canonical. In Bing, import the verified property or apply its DNS verification, submit the sitemap and inspect URLs. [Rich Results Test](https://search.google.com/test/rich-results) · [Search Console verification](https://support.google.com/webmasters/answer/9008080) · [Bing Webmaster Tools](https://www.bing.com/webmasters/help/webmaster-support-24ab5ebf)
- Refresh preview caches after deployment and use authorized private or unpublished composer previews. Review the homepage, résumé, Hall of Fame and Press in LinkedIn and Facebook. Paste their URLs in unpublished X and WhatsApp drafts and compare title, image crop and canonical destination. The game fragment shares the homepage card. No external card refresh or public post was performed in Phase 2. [LinkedIn Post Inspector](https://www.linkedin.com/post-inspector/) · [Facebook Sharing Debugger](https://developers.facebook.com/tools/debug/)

## Browser and physical-device release checks

The full 355-case Playwright matrix reached a terminal result in 17.2 minutes. The table records the original five-worker run, before targeted test-harness corrections. Rechecks are tracked separately so repeat passes do not hide the original failure rate.

| Project | Passed | Failed | Skipped |
|---|---:|---:|---:|
| Chromium | 65 | 12 | 13 |
| Chromium software WebGL | 0 | 3 | 0 |
| Desktop WebKit | 63 | 3 | 24 |
| Firefox | 21 | 7 | 14 |
| iPhone WebKit emulation | 56 | 4 | 30 |
| Android Chromium emulation | 23 | 1 | 16 |
| **Total** | **228** | **30** | **97** |

Vitest passed 63 tests and Laravel passed 19 tests with 184 assertions. Nine final-build Apache Playwright tests passed, and the separately added built-site cross-route Play Game test passed after the lazy homepage loaded. The 10 focused navigation, Press and lazy-artwork checks passed. The two targeted crossfade/handoff reruns passed after correcting test readiness and mobile rotation. The broad iPhone WebKit emulation passed the direct and cinematic boss, gate and completion sequences, plus Play Again in the direct sequence. Its diagnostics showed zero retained intro canvases and zero intro image sources at entry into gameplay. The iPad-emulated boss and Android portrait Codex both passed isolated rechecks after failures in the first matrix. [Case-level test outcomes and classification](evidence/phase-2/browser-verification.json)

| Findings | Classification and impact |
|---|---|
| Press navigation in WebKit and Firefox, and lazy artwork handoff in the isolated preview | Confirmed test defects. The navigation helper now waits for the lazy route’s menu to mount, and the preview test clicks its own Play Game button. Corrected assertions passed in the focused rerun |
| Play Game from a professional page and quest-departure dialog | The former exceeded the dev assertion window but had a visible briefing in the failure snapshot. The built-site route and focused dev reruns passed. The latter initially lost its test interception connection and passed its isolated rerun |
| Desktop WebGL art restoration | Default Chromium fell back to DOM and failed the initial WebGL assumption, matching the Phase 1 baseline. The software-GL restoration test also failed on baseline and repeated candidate runs. Release impact is recovery after a graphics reset, potentially leaving a user with fallback art or a stuck transition. Verify loss and restore on hardware-backed desktop Chrome and review the software-GL trace before accepting this failure |
| Other forced context-loss cases | The software-GL run hit timeouts in both Phaser and the parallax fallback test. All three forced-loss tests also failed in the single-worker recheck. Exercise actual restore events and check canvas, loop and audio ownership before considering a renderer change |
| Crossfade, audio sign and katana timing | The desktop Chromium sword cue missed a 50 ms assertion. Phase 1 recorded a baseline failure of the same timing test, while several Phase 2 engines passed. Startup/crossfade and katana cases also failed under load in individual engines. Firefox and iPhone WebKit passed the crossfade/handoff test after its fixture waited for actual renderer readiness and rotated the emulated phone before navigating out of the quest. The independent Chromium/WebKit timing probes still call for cue onset, cutoff and visual tip alignment on hardware. Fix actual timing or recovery defects separately from the SEO/performance branch |
| Desktop boss, iPad boss and Android portrait Codex | Unresolved. Chromium’s synthetic boss fixture sometimes failed at a collectible lookup or timed out, while iPhone WebKit completed both entry paths. Rerun the iPad case with the recorded rotation settings and assert the checkpoint transition before moving the synthetic player to the next collectible. Verify the physical boss-to-gate and Play Again sequence independently |
| Desktop safe areas, chapter readiness and remaining mobile route assertions | Several failures timed out during browser context creation, initial loaders or navigation. Compare the same desktop viewport/zoom list in a one-worker run, and collect slow-device first-paint traces before labeling unresolved loader cases as environmental. A desktop screenshot gives only a representative viewport check |

Physical and emulator results are tracked separately below. On each available device, cover cold opening, chapter navigation through VII and Draw Your Sword, direct and cinematic game entries, Codex collection, the Demon Samurai, Golden Gate and résumé recovery, completion and Play Again. Repeat both audio settings and portrait-to-landscape changes. Use a local or authenticated staging leaderboard. Baseline or headless browser data do not establish that past mobile memory freezes or Web Audio races are absent on hardware.

A paired physical iPhone 14 ran Safari on iOS 18.7 against a LAN-only build backed by isolated SQLite. The founder reported that everything loaded with no issues. The scoped server recorded physical Safari successfully retrieving later chapter artwork, including Golden Gate and Chapter VII assets. It did not record a game bundle request or gameplay API call during that observation window, so boss combat, completion, Play Again and audio modes have no independently verified physical result. The LAN build used the candidate artwork and lifecycle with an earlier Latin subset revision. iPhone Mirroring timed out, and no physical iPad or Android device was available. Desktop and mobile Playwright engines are separate evidence.

## Reproduction

Build each revision with `VITE_PARALLAX_INTRO=true npm --prefix frontend run build` and use separate output directories. Serve each with equivalent Apache and gzip settings. Run Lighthouse three times per route with `--output=json --save-assets --chrome-flags="--headless --disable-gpu --no-sandbox" --max-wait-for-load=25000`. For the built-site structural checks, run `VITE_PARALLAX_INTRO=true SEO_APACHE_BASE_URL=http://127.0.0.1:<port> npx playwright test -c playwright.production.config.js` from `frontend`. The full matrix used `npx playwright test --workers=5` and a fresh development port. Use one worker on a quiet host for final timing and graphics recovery rechecks.

## Release decision

This milestone is for review on the feature branch. Physical-device acceptance, a clean or explicitly accepted regression matrix, edge redirect verification and signed-in external validation are release gates. See the updated [implementation checklist](seo-implementation-checklist.md).
