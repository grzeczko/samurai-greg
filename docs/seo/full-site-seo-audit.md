# Samurai Greg and Rzeczko.com SEO audit

**Audit date** December 2, 2026, Central Time

**Audited source** `91b361fa6aa9880db146b70af4bd6ce1ceda0e30` on remote `main`

**Candidate** Local branch `feat/full-site-seo-optimization`

**Production evidence** Public SiteGround responses captured from approximately 10:16 to 10:25 p.m. CT. Main JS `index-DdMJurx_.js` and CSS `index-CobKu0xX.css` matched the baseline build. The homepage reported `Last-Modified: Thu, 03 Dec 2026 04:03:05 GMT`. The public response carried no Git SHA or deployment run ID. Asset hashes support the source comparison. They do not independently identify every deployed file or the Laravel release.

## Executive summary

The live résumé and Press pages already had route-specific HTML metadata. The remaining page requests fell through to the homepage shell. That produced homepage canonicals and social previews for Contact and Hall of Fame, plus HTTP 200 for missing pages and development preview paths. Production also answered at both hostnames and both schemes in the sampled variant.

The candidate generates individual HTML entry documents, metadata, JSON-LD and an eligible-URL sitemap from one Vite registry. Apache normalizes known URL aliases and serves a real 404. The existing cinematic and Phaser application still own their original interactions. The generated HTML includes a human-readable no-script résumé and seven-chapter transcript. Scope and evidence for JavaScript-disabled content, search rendering and release sign-off are detailed below.

**Release status** Ready for branch review. Production readiness remains conditional on the SiteGround HTTPS redirect check, third-party production validation, and physical-device gameplay verification. No production deployment was performed.

## Architecture and scope

Vite builds a React 19 SPA with React Router. A build plugin writes per-route entry HTML to the SiteGround document root. The homepage lazy-loads the custom parallax renderer with a WebGL desktop path and DOM artwork on supported mobile devices. A user-entered game mounts Phaser 4 on demand through `GameSlot`. Chapters I–VII, the full-story reader and the game are states or sections of the homepage. They do not have independent production routes. A legacy desktop build flag can render the game at the root instead of the cinema. The audited baseline and candidate use the cinematic setting.

On SiteGround, nginx fronts Apache. The GitHub Actions release builds the frontend, syncs `dist` into `public_html`, and deploys Laravel separately. The PHP bridge under `/api/` dispatches contact and leaderboard requests to Laravel. It does not render portfolio pages. The production workflow is triggered by pushes to `main` and supports manual dispatch, so approval needs to precede any merge.

## URL inventory

The five indexable URLs and the legacy gateway have full records in the [page-by-page metadata inventory](url-inventory.md). The entries include initial and client metadata, page headings, internal and external destinations, rendering method, sitemap status, and relevant accessibility and performance evidence. Candidate HTTP statuses below were verified with Apache for the frontend, with Laravel feature tests covering the API.

| URL or family | Production baseline | Candidate or disposition |
|---|---|---|
| `/` | 200, home metadata and seven no-script chapters, listed | 200, self-canonical, index, listed, WebPage and VideoGame |
| `/resume` | 200, self-canonical résumé head, short no-script description, listed | 200, self-canonical, index, listed, ProfilePage, full no-script résumé |
| `/press` | 200, self-canonical Press head, shared home social art, listed | 200, self-canonical, index, listed, CollectionPage and dedicated art |
| `/hall-of-fame` | 200, homepage head and transcript, listed | 200, self-canonical, index, listed, HTML introduction. Live rankings load via the existing API |
| `/contact` | 200, homepage head and transcript, listed | 200, self-canonical, index, listed, ContactPage. Form requires JavaScript and reCAPTCHA |
| `/home` | 200, homepage head before React, listed | 200, legacy gateway, self-canonical and noindex, omitted. Existing URL still works |
| `/#story-transcript`, chapters I–VII | One document, seven no-script sections and the cinematic/Codex reader | Crawlable reader link and seven semantic sections. The fragment opens the existing reader with JavaScript enabled |
| `/#quest-section` | Existing game invitation anchor target. Game entry links depended on React navigation state | Crawlable invitation link. A direct fragment visit reaches the invitation, while ordinary in-site Play Game clicks retain the existing handoff |
| `/story`, `/game`, `/play` | 200 shell. No registered pages | 404. No stand-alone game or story page was introduced |
| `/privacy`, `/privacy-policy` | 200 shell. No registered policy page | 404. Publish a policy after the founder confirms the underlying data-handling facts |
| `/index.html`, `/resume.html`, `/press.html` | 200 duplicate entry files | One 301 to the canonical path. Other generated `.html` aliases normalize the same way |
| `/resume/`, `/RESUME`, `/RESUME.HTML/` | Sampled slash and case variants returned 200 | 301 directly to `/resume`. The same convention applies to the other named routes |
| `/resume?utm_source=seo-audit` | 200 with résumé canonical | 200 with clean résumé canonical, clean OG URL and no query in sitemap. Attribution parameters are preserved |
| `/?questDiagnostics=1` | 200 with home metadata. The standard build excludes diagnostic hooks | 200 with clean canonical plus `X-Robots-Tag: noindex`. Debug builds still require access controls |
| `/intro-preview`, `/resume-review.local`, `/chapter-vii-cta.local` | 200 shell. These are development/review sources outside the production route registry | 404. Build artifacts and sitemap omit them |
| `/seo-audit-missing`, `/404.html` | Unknown path returned 200. Baseline build had no meaningful 404 document | 404 and noindex with working path links |
| HTTP apex, HTTP www, HTTPS www | All three sampled variants directly returned 200 | Apache candidate redirects the www host to the HTTPS apex. SiteGround must enforce HTTPS at the edge for the HTTP apex |
| `/robots.txt`, `/sitemap.xml` | 200, appropriate text/XML MIME types. Six sitemap URLs and no dates | 200, public assets crawlable. Five canonical HTML URLs with December 2 lastmod for meaningful metadata/structured-data changes. Route entries carry their own dates |
| `/assets/Gregory_Rzeczko_Resume_2026-5O-insHN.pdf` | 200, `application/pdf`, 120,105 B | Existing fingerprinted path and document preserved, no sitemap entry |
| `/assets/Gregory_Rzeczko_Resume_2026-DnyiGxtQ.docx` | 200, Office Open XML MIME type, 33,974 B | Existing fingerprinted path and document preserved, no sitemap entry |
| `/site.webmanifest`, favicons and CSS/JS/artwork | Manifest returned 200 without Content-Type. JS returned 200 `application/javascript`, sample art 200 `image/webp` | Manifest gets `application/manifest+json`. Assets remain directly available. Non-document resources stay outside sitemap |
| `/api`, `/api/` | `/api` returned 301 to `/api/?__api_path=` | `/api` returns a clean 308 to `/api/`. Laravel handles the API root response. Apache tags API responses noindex |
| `GET /api/high-scores`, `GET /api/high-scores?view=chronicle&page=1` | Both returned 200 JSON. No IP or hash fields in either sampled response | Same application handling and pagination, with noindex on API responses. The website UI loads additional rankings without crawlable sort or filter URL permutations |
| `POST /api/contact`, `POST /api/high-scores`, `POST /api/high-scores/session`, `POST /api/high-scores/session/{session}` | Defined in Laravel. Live GET Contact returned 405. Live writes were outside this audit | Privately exercised by Laravel tests with test data. No sitemap entries |
| `/api/health`, `/api/leaderboard` | 404 | No public route. Laravel owns API 404s |

## Findings and severity

| Severity | Confirmed observation | Candidate result and remaining evidence |
|---|---|---|
| High | Production returned 200 with the homepage body and canonical for arbitrary missing paths, obsolete-looking entries, and development preview URLs. Example `/seo-audit-missing` | Apache returns a genuine 404 and a plain HTML recovery page. Tests cover the missing path, direct error URL and development aliases |
| High | Contact and Hall of Fame delivered home canonical, title, description and social tags before JS. `/home` was listed while serving the same homepage head | All named entry documents contain route-specific metadata. The low-value gateway now declares noindex. Vite builds the sitemap from the same registry |
| High | HTTP and www variants served content directly. Direct `.html` duplicates and trailing slash routes also returned 200 | Candidate HTTP tests verify app-path redirects. The www Apache rule is in the candidate. The live HTTPS apex redirect requires SiteGround configuration and release validation |
| High | No privacy policy route exists. The current Laravel model can retain encrypted submission IPs and the Contact UI uses Google reCAPTCHA | Founder should establish accurate notice, retention and data-handling facts. No policy copy or crawler choice was inferred |
| High | Baseline mobile LCP exceeded 2.5 s for home, Press and Hall of Fame. Press and Hall of Fame exceeded 0.1 CLS | Route image preloads, reserved initial layout space and WOFF2 reduce lab transfer and improve selected timings. The homepage remains above target. See measurements |
| Medium | Résumé experience was selectable in React, but its direct no-script HTML had only a heading and short description. Navigation and recognition discovery depended heavily on JS | No-script HTML uses the same résumé data, transcripts and verified press entries, with crawlable anchors and download links. Search Console rendered HTML verification remains necessary |
| Medium | Initial HTML had no JSON-LD. Client JSON-LD treated unrelated pages as generic creative works and repeated the same software-application entity | Initial and client templates use one stable Person and WebSite ID with page-specific types. The home game is a VideoGame. No game rating, review or award was added |
| Medium | The five TTF assets totaled 3.82 MB uncompressed on disk, although each route requested only a subset of them. Press and Hall of Fame discovered their largest image late | Full-repertoire WOFF2 replacements verified against the original glyph maps, metrics and variation axes. Press and Hall of Fame only preload their measured above-the-fold artwork. Hero rotation and image lifecycle changes remain outside this patch |
| Medium | Press and Hall of Fame had no dedicated share art. Home and résumé already used separate 1200 × 630 JPEGs | All five requested compositions exist. Hall of Fame and Press use dedicated OG/X images. The game’s artwork attaches to VideoGame JSON-LD because URL fragments share the homepage HTTP head |
| Medium | The audio sign's accessible name omitted its visible `Audio On/Off` text. `/home` lacked a main landmark | Accessible name includes the visible state. The legacy page now has a main element. Existing native dialog, nav, focus and reduced-motion handling was checked in browser tests where available |
| Medium | PDF has selectable text but lacks PDF tagging. DOCX has a blank title, generic creator and mostly visual section headings | Prioritize the canonical HTML résumé. Keep existing download URLs and formats. Document remediation and document-index policy need a separate release plan |
| Medium | Production response samples showed no explicit cache max-age for fingerprinted JS, no CSP in sampled HTML, and no Content-Type on the manifest | Manifest MIME fixed in Apache. Inspect SiteGround cache rules and trial a report-only CSP after enumerating reCAPTCHA origins. See infrastructure release gates |
| Low | Existing Phaser article linked through a hostname redirect. One historic employer link did not resolve in the audit environment | Phaser destination now uses the verified canonical publisher URL. Historical employer text stays factual. Recheck DNS and confirm a suitable replacement before changing that link |
| Low | No GA4 code was found in tracked frontend source or sampled initial HTML, despite the request referencing an existing integration | Founder can confirm any edge-injected tag, property, or prior integration before enabling events or connecting measurement |

No Critical finding was confirmed.

## Crawlability, semantics and accessibility

- Direct HTML now provides titles, descriptions, canonicals, social tags and JSON-LD. Public HTML fallback paths are crawlable anchors. The modern résumé is already a selectable React article outside canvas. The no-script version is an accessible document generated from `resumeData.js` for JavaScript-disabled visitors. Googlebot's rendered view should be confirmed in Search Console during release. Persistent server-rendered React and server-rendered live rankings would require separate design approval. [Google JavaScript SEO basics](https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics)
- Home, résumé, Press, Contact and Hall of Fame each exposed one visible H1 in the 42 route/browser smoke checks. The résumé uses H2 sections and H3 entries, Press uses article headings and a publication date, and Hall of Fame uses table headers with scopes and bidirectional isolation on user-provided text. The game uses its existing interface and canvas. The transcript and HTML résumé provide text paths to the story and professional history.
- Form controls have visible labels, autocomplete hints, field-error associations and status or alert feedback. Live delivery was not exercised. Review reCAPTCHA keyboard and VoiceOver interaction with a valid challenge and send a founder-approved staging test message.
- Browser checks covered browser layout, available headings, and renderer isolation. Automated scores do not establish WCAG conformance. Test VoiceOver and TalkBack focus transitions through opening, nav, chapter cards, dialogs, game controls and recovery. Check keyboard-only play, minimum target size and contrast over animated backgrounds during the device acceptance run.
- Robots allows public pages and resources. Candidate API and diagnostic query headers prevent indexing while permitting resolution of the directive. Keep authentication or IP allowlisting ahead of any staging or diagnostic deployment. Only the standard build belongs on the public host. [Google sitemap guidance](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap)
- Candidate canonicals, og:url fields and sitemap URLs use the same HTTPS apex, with `/` at the origin and bare slugs elsewhere. Known redirects preserve query strings. During release, test mixed host and path variants for combined hops, TLS certificate coverage of www, and HTTP edge behavior. [Google canonical guidance](https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls)

## Personal entity, content, recognition and discovery

The canonical Person uses Gregory W. Rzeczko, the site-facing Principal Software Architect & Engineer title, Nashville, Tennessee, and public profiles already cited by the résumé. Employment titles remain those in the source résumé, including Senior Software Architect as a role. The résumé covers enterprise systems, full-stack delivery, AWS, Azure, AI and MCP in existing text. GitHub and Stack Overflow were reachable and LinkedIn returned an automated-access 999 in the HTTP check. Confirm ownership in a signed-in session before adding more `sameAs` entries. Education stays visible in the existing résumé. Add education to the Person graph only once affiliation and the intended level of qualification have been reviewed.

The résumé represents one affiliated person and is the candidate ProfilePage. The homepage VideoGame uses the existing game section and approved artwork. Hall of Fame remains a WebPage because rankings are live and user-provided. A ContactPage describes the contact route and Press remains a CollectionPage for independent coverage. With a shallow route tree, BreadcrumbList would add no navigation value. Schema.org validity and Google rich-result eligibility are separate checks. [Google ProfilePage requirements](https://developers.google.com/search/docs/appearance/structured-data/profile-page) · [Supported Google search features](https://developers.google.com/search/docs/appearance/structured-data/search-gallery)

The Phaser feature title, publisher and July 17, 2026 publication date match the source. The existing list-based recognition model can add dated entries for FWA, Awwwards or CSS Design Awards when real coverage or an award exists. A technical case study on Phaser/Laravel integration, resource budgets and mobile handoff could earn links from Phaser and frontend communities. A second case study on enterprise architecture or MCP could substantiate a professional specialty using approved public examples. Keep profiles cross-linked and use accurate recognition descriptions in submissions. [Phaser News feature](https://www.phaser.io/news/2026/07/samurai-greg-phaser-resume-game)

HTML text, page-specific metadata, accurate entity data and crawlable links help search and AI discovery. OpenAI documents OAI-SearchBot for search discovery and GPTBot for potential training use, with independent controls. Google describes separate Search generative-AI and Google-Extended controls. Rules governing model training remain a founder decision. `llms.txt` is an optional experiment and supplies no established visibility requirement. [OpenAI crawler controls](https://developers.openai.com/api/docs/bots) · [Google AI Search guidance](https://developers.google.com/search/docs/appearance/ai-features) · [Google generative AI controls](https://developers.google.com/search/docs/fundamentals/gen-ai-controls)

## Sharing, outbound links and downloaded documents

[Social artwork screenshots](evidence/social-previews.webp) show the 1200 × 630 candidate compositions. All image URLs use the HTTPS apex. Local crawler-style requests verified image headers and alt metadata. LinkedIn, Facebook, X, WhatsApp, Reddit and email link generation was checked in the existing share dialog suite. The artwork gallery shows local preview compositions. Live LinkedIn, Facebook and X links reached login, WhatsApp offered a prefilled app handoff, and Reddit required a human challenge. The email URL was checked without sending mail. Signed-in preview crops and caches require a deployed candidate. Use post-release share inspectors and private composer previews to verify cache refresh and platform-specific crops. Publish test posts only if separately authorized.

GitHub, Stack Overflow, the Phaser and repository links in the global footer, the verified Phaser article, MusicBattleX, Deloitte, MSG and High 5 Games were reachable in the audit. LinkedIn returned 999 and West Elm 403 to the probe, which is insufficient to call them broken. TheMusicHutch timed out. `www.ddbhealth.com` returned DNS failure from this network. The report preserves each as measured and avoids assuming permanent link availability.

The PDF is three pages, contains 9,360 selectable characters and rendered with the existing text and headings. PDF metadata contains the filename-style title and author Gregory Rzeczko. PDF parsers found no tagged structure tree. The DOCX has native text, 51 ListBullet paragraphs and one technology table. Its document title is blank and its creator is `python-docx`; last editor is Gregory Rzeczko. The HTML, PDF and DOCX use aligned headline roles and cover the same core career sections. A complete line-by-line employment reconciliation and Word-rendered assistive-technology audit remain pending. No document bytes changed. Retain the ATS-friendly layout. Improve DOCX properties/heading styles and export a tagged PDF in a dedicated document revision.

**Document indexability** Maintain the HTML résumé as the primary search URL. Consider a PDF HTTP canonical to `/resume` if Search Console finds duplicate competition, or an `X-Robots-Tag: noindex` if independent document visibility is undesirable. Keep both downloads reachable. First establish stable public download URLs and redirects for existing fingerprinted paths when changing document bytes. No document indexing policy changed. [Google canonical HTTP headers](https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls)

## Infrastructure, privacy and analytics

- Production samples were TLS-capable, used HTTP/2 on HTTPS, and served gzip HTML with `Vary: Accept-Encoding`. Fingerprinted JS had a correct MIME type, ETag and Last-Modified. Check the release behind SiteGround's CDN, then set long immutable cache lifetimes for fingerprinted assets only. Keep HTML, sitemap, robots, standalone social files and unversioned artwork on short revalidation policies.
- Bootstrap and backend environment files are outside `public_html` in the production workflow. No private server configuration or staging auth was available for audit. Review TLS/redirect settings, response headers, PHP debug settings and review-host access in Site Tools. Measure remote TTFB and CDN cache behavior with repeat requests. Report-only CSP should include the exact frontend `script-src`, `connect-src` and reCAPTCHA `frame-src` requirements before enforcement.
- The leaderboard index and chronicle sample exposed row fields for rank, player name, location, duration, codices and completion date. Neither response included IP, IP hash or user-agent hash. The model encrypts submission IP independently of public serialization, and feature tests cover historical preservation, private fields and validated session flow. React renders player/location strings as escaped text in `bdi`. The candidate leaves validation, diagnostic run exclusions and Hall of Fame data unchanged.
- Founder should confirm consent and any existing GA4 injection in Tag Assistant and GA4 DebugView. After approval, use a single SPA page-view owner keyed by normalized path with query/fragment omitted. Suggested events are `resume_view`, `resume_download` with `format`, `share_resume` with destination, `game_start`, `game_complete`, `hall_of_fame_submit`, `contact_success` and `press_click`. Emit mutation events once on confirmed success and use a local per-run guard on gameplay transitions. Do not send contact fields, player names/locations, IPs or full query strings. No analytics account, credentials or verification records were available for use.

## Mobile Lighthouse baseline and candidate

Lighthouse 13.7.0 used default mobile simulated throttling in headless Chrome against baseline and candidate builds served on loopback Apache 2.4.67. The production frontend asset hashes matched the local baseline. These are comparable local navigation runs with one recorded sample per page and ordinary lab variability. SiteGround network/CDN latency and real-user INP were outside this measurement. The Contact requests include reCAPTCHA. Hall of Fame used its live read API. [PageSpeed Insights lab and field methodology](https://developers.google.com/speed/docs/insights/v5/about)

| Route | Performance | Accessibility | Best practices | SEO | LCP (s) | CLS |
|---|---:|---:|---:|---:|---:|---:|
| `/` | 74 → 75 | 100 → 100 | 100 → 100 | 100 → 100 | 11.25 → 7.54 | 0.000 → 0.001 |
| `/resume` | 98 → 98 | 100 → 100 | 100 → 100 | 100 → 100 | 1.50 → 1.50 | 0.075 → 0.075 |
| `/press` | 76 → 93 | 100 → 100 | 100 → 100 | 100 → 100 | 4.28 → 3.15 | 0.197 → 0.000 |
| `/hall-of-fame` | 59 → 89 | 100 → 100 | 100 → 100 | 100 → 100 | 5.03 → 3.69 | 0.581 → 0.000 |
| `/contact` | 98 → 98 | 100 → 100 | 100 → 100 | 100 → 100 | 1.50 → 1.50 | 0.077 → 0.077 |
| `/home` | 100 → 100 | 98 → 100 | 100 → 100 | 100 → 66 | 1.50 → 1.50 | 0.000 → 0.000 |

| Route | FCP (s) | TBT (ms) | Speed Index (s) | Main thread (ms) | JS transfer (KiB) | Total transfer (KiB) | Requests |
|---|---:|---:|---:|---:|---:|---:|---:|
| `/` | 1.50 → 1.51 | 6 → 35 | 3.11 → 3.23 | 3559 → 3360 | 449 → 449 | 3044 → 1899 | 26 → 26 |
| `/resume` | 1.50 → 1.50 | 0 → 0 | 1.50 → 1.50 | 251 → 213 | 353 → 354 | 637 → 575 | 7 → 7 |
| `/press` | 1.50 → 1.50 | 0 → 0 | 1.50 → 1.50 | 291 → 219 | 355 → 356 | 687 → 614 | 10 → 10 |
| `/hall-of-fame` | 1.50 → 1.50 | 0 → 0 | 2.46 → 1.50 | 323 → 306 | 363 → 364 | 804 → 727 | 12 → 12 |
| `/contact` | 1.50 → 1.50 | 23 → 46 | 1.50 → 1.50 | 432 → 485 | 707 → 708 | 1069 → 991 | 14 → 14 |
| `/home` | 1.50 → 1.50 | 0 → 0 | 1.50 → 1.50 | 197 → 466 | 353 → 354 | 642 → 562 | 7 → 7 |

Press and Hall of Fame reached good lab CLS. The legacy gateway’s SEO score fell as intended because it now declares noindex. All five indexable pages scored 100 in the SEO category before and after, even though the pre-script metadata defects were visible in the raw HTTP captures. The home, Press and Hall of Fame LCP metrics still exceed 2.5 s. Homepage total blocking time increased from 6 to 35 ms. Measured main-thread time decreased from 3.56 to 3.36 s in the candidate sample. Repeat several cold runs on representative devices to quantify CPU variance.

## Asset and runtime observations

- The build contains about 36 MiB of assets and 10 MiB of parallax artwork. These are inventory sizes, not initial transfers. A SHA-256 check found no byte-identical duplicate among build PNG, JPEG, WebP, TTF, MP3 and WAV files. Retina/low-resolution art and alternate cropping policies can create visual duplicates with different bytes.
- The mobile homepage requested 14 local images in the sampled navigation. Width × height × 4 estimates roughly 30.7 MiB of decoded RGBA in both runs if all those images were resident simultaneously. This estimate excludes canvas buffers, mipmaps, CPU/GPU copies and memory released during navigation. The measured LCP resource was the 46,096 B `char_26_samurai_body.webp` image created by the renderer, after the artwork schedule and layout became ready.
- Full-repertoire WOFF2 reduced the five self-hosted fonts from 3,819,844 B to 1,138,668 B on disk. Existing `font-display: swap` remains. Keep webfont audit scoped to the weights and scripts present in licensed variable fonts. Prefetch and preload only after measurements identify a critical path.
- Existing cinematic artwork is delivered as WebP and has separate mobile files. Gameplay sprites and textures retain their original alpha and frame behavior. The game module is approximately 1.60 MB minified and 438 kB gzipped. The Chromium site-route smoke check did not fetch it or the cinematic chunk on résumé, Press, Contact, Hall of Fame or the gateway.
- The cinematic score has 8.57 MB and 13.93 MB MP3 tracks, plus smaller effects. Existing tests exercise native source switching and release behavior. Treat music encoding and candidate AVIF/texture changes as deliberate follow-ups with texture alpha, decode, audio seek/loop timing and iOS physical-device validation. The old 1.43 MB ICO remains reachable for older clients and referenced browser markup prefers the 64 px PNG.
- The homepage’s mobile LCP discovery audit shows the renderer inserts the affected image. Verify a first-paint approach and preload candidate in a separate rendering change. Retain Balanced mode, existing image preparation limits and game lifecycle, and retest on actual hardware before changing loading order or format.

## Additional validation evidence

Schema.org Validator reported 0 errors and 0 warnings for each of the five candidate JSON-LD snippets tested. The last edit added the existing résumé summary as the Person description. The final built HTML passed local JSON-LD regression checks. The root graph identified its nested VideoGame, and the résumé was identified as ProfilePage. Google’s Rich Results Test asked for login after submitting the code sample. Live URL eligibility and indexing are pending approval and deployment. [Schema.org Validator](https://validator.schema.org/) · [Google Rich Results Test](https://search.google.com/test/rich-results)

The mobile lab also sampled two menu taps per route, with emulated Pixel 7 and 4× CPU slowdown. Longest observed interaction durations, before → after, were root 72 → 72 ms, résumé 16 → 24 ms, Press 16 → 16 ms, Hall of Fame 16 → 16 ms and Contact below 16 → 16 ms. These sampled Event Timing measurements cover menu interactions only. A field INP percentile requires real-user data.

## Implementation, verification, and release gates

The first review group covers `frontend/src/seo.js`, `frontend/tools/route-html.js`, the HTML template, robots/sitemap, Apache redirects, social JPEGs, and related navigation and tests. The performance group covers font packaging, targeted image priorities, loading-space reservations, and the audio label. The local-only Vite configuration permits the existing sibling soundtrack directory so browser regressions can fetch those assets. The production deployment workflow, contact API, Hall of Fame storage/serialization, and gameplay engine were not changed.

| Check | Result |
|---|---|
| Vite production build and Vitest | Build passed. 63 tests passed in nine files |
| Laravel API and privacy tests | 19 passed, with 184 assertions |
| Apache-served Playwright production suite | 7 passed, including script-disabled content, redirects, robots/sitemap, the two downloads and gameplay entry |
| XML schema and public bot probe | sitemap.org XSD validated. Five Googlebot-style local requests returned 200 HTML. Apache 301 www target and original query verified, along with clean API 308 and noindex |
| Desktop, phone and tablet route smoke | 42 route/browser checks passed with no horizontal overflow. Engines included Chrome, Firefox, desktop WebKit, Android Chromium emulation, iPhone WebKit emulation and iPad WebKit emulation in both orientations |
| Focused Hall of Fame / sharing / crossfade | All nine Hall of Fame cases passed across Chromium and desktop/mobile WebKit. All four focused sharing and crossfade cases passed across Chromium and WebKit |
| Existing browser suite | Chromium gameplay scenarios passed through both direct and cinematic Demon Samurai, Golden Gate and game completion. The full matrix did not reach a clean pass. Headless WebGL context handling, one sword/audio timing case and the lazy-artwork handoff case also failed on the baseline. The dedicated Chromium WebGL project passed Phaser context-loss recovery and the parallax fallback case on the candidate. A wheel-entry assertion failed once in the broad run and passed on the baseline. The broader suite and actual Safari/iOS/Android hardware remain release checks |
| Lint | Changed files passed. The repo-wide lint still reports two Fast Refresh issues in the existing local résumé review entry |

The [implementation and webmaster checklist](seo-implementation-checklist.md) lists the operational steps and approval gates. See [desktop screenshots](evidence/desktop-chrome.webp) and [mobile WebKit screenshots](evidence/iphone-webkit.webp), and [the desktop Phaser entry](evidence/desktop-phaser-entry.webp). These are local candidate renders. Browser automation does not substitute for deployed platform previews, real devices, CrUX or verified webmaster access.
