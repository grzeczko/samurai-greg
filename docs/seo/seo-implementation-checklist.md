# Rzeczko.com SEO implementation and release checklist

## Candidate implementation

- [x] Audit current remote main and capture read-only production responses.
- [x] Serve route-specific metadata, JSON-LD and selectable JavaScript-disabled content.
- [x] Normalize documented path aliases, exclude the legacy gateway and diagnostic URLs from sitemap, and return HTTP 404 for missing paths.
- [x] Generate the XML sitemap from canonical routes. Update a route’s `lastModified` when visible content, meaningful links or structured data changes.
- [x] Add candidate OG/X artwork for Press and Hall of Fame. Include a dedicated game image in VideoGame markup. Preserve the existing homepage, résumé and global sharing assets.
- [x] Verify download MIME types and existing public document integrity. Preserve the résumé links while the files remain unchanged.
- [x] Compare mobile Lighthouse results on Apache and verify route-level code loading. Run automated checks for representative pages, links, statuses, fallback content, social tags, structured data syntax and downloads.
- [x] Verify Hall of Fame API privacy with read-only responses and Laravel tests. Keep production free of diagnostic packages and test runs.

## Founder approval required

- [ ] Approve merge and deploy explicitly. The SiteGround workflow runs on pushes to `main`.
- [ ] Confirm privacy notice facts and owner for contact data, Google reCAPTCHA, leaderboard display, encrypted IP retention, and removal requests. Approve policy content and canonical URL.
- [ ] Approve any existing-architecture prerendering changes that would move core React pages or leaderboard data into persistent initial HTML, and any dedicated game route. Review replay, share URL behavior, rank submission, mobile Web Audio and resource ownership before adding an alternative entry.
- [ ] Confirm crawler-policy preferences separately for search and model-training crawlers. Keep staging/diagnostic environments private with authentication or IP restriction.
- [ ] Confirm external profile ownership, historic external links, any existing GA4 property, and consent configuration before enabling events.
- [ ] Decide on document indexability and permissions for tagged PDF and DOCX accessibility updates. Establish stable download links and preserve historical hashed URLs before replacing files.

## Before release

- [ ] Install the SiteGround HTTPS apex redirect, or confirm an existing edge rule. Verify matching certificates for apex and www, one hop for common combined aliases, no loops behind nginx, query preservation and valid API handling.
- [ ] Verify the artifact on authenticated staging with SiteGround-equivalent Apache and Laravel. Check direct and client navigation, an unknown 404, document MIME types, API noindex headers, robots and XML sitemap.
- [ ] Run the full production browser suite and confirm any local development suite failures. Use actual macOS Safari plus a physical iPhone/iPad and Android device to verify touch navigation, portrait/landscape, cinematic chapters, Candidate A cards, Centered Folio, sword/audio timing, reduced motion, Codex, gameplay, Demon Samurai, Golden Gate, postgame share, rankings, and full memory/audio handoff. Use test data and a non-production leaderboard.
- [ ] Test Contact reCAPTCHA, accessibility and a real approved test delivery on staging. Check keyboard/focus, VoiceOver and TalkBack, and contrast over animated scenes.
- [ ] Test deployed structured data with Schema.org Validator and Google Rich Results Test. Confirm rendered text in URL Inspection after deployment.
- [ ] Review caching and compression at the CDN, CSP in report-only mode, private review host restrictions and production error handling.
- [ ] If deploying a missing-content recovery route, verify status remains 404 through the edge as configured in Apache.

## Google Search Console

- [ ] Add or confirm a Domain property for `rzeczko.com`. Verify by adding the owner-provided DNS TXT record, or use existing verification. Do not generate a replacement token.
- [ ] Submit `https://rzeczko.com/sitemap.xml` after deployment. Verify that the sitemap is read and reports the five intended URLs.
- [ ] Inspect the live root, résumé, Press, Hall of Fame and Contact. Compare selected and declared canonical, indexing eligibility, HTML, screenshot and loaded resources. Request indexing as appropriate after checks pass.
- [ ] Review the legacy gateway exclusion, 404s, redirect variants, document duplicates, mobile Core Web Vitals, and Search Performance. Record whether CrUX provides enough traffic for origin or URL measurements.
- [ ] If using GA4, link the existing verified property. Validate single page views and successful events in DebugView without contact or leaderboard PII.

[Google Search Console ownership](https://support.google.com/webmasters/answer/9008080) · [Google sitemap guidance](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap) · [PageSpeed Insights methodology](https://developers.google.com/speed/docs/insights/v5/about)

## Bing Webmaster Tools and social sharing

- [ ] Add or import the canonical property using the founder’s verified Search Console account, or verify using Bing-provided DNS/HTML instructions. Submit the same sitemap and inspect the important URLs.
- [ ] Confirm crawler fetches, canonical selection, index counts and sitemap processing. Review search-discovery and crawler controls in public edge configuration.
- [ ] Refresh LinkedIn and Facebook preview caches where inspector tools support it. Check X, WhatsApp, Reddit and email in private composer previews for image crop, correct title and canonical destination. A game fragment uses the homepage social card.

[Bing Webmaster Tools help](https://www.bing.com/webmasters/help/webmaster-support-24ab5ebf)

## Repeatable checks

Run with the repository’s existing Node/PHP dependencies. The Apache-specific Playwright test requires an Apache-served candidate and is skipped when using Vite Preview.

```sh
cd frontend
npm test
npm run build
VITE_PARALLAX_INTRO=true SEO_APACHE_BASE_URL=http://127.0.0.1:8762 npx playwright test -c playwright.production.config.js
npm run test:e2e
cd ../backend
php artisan test
```

For Lighthouse CI, start with a scheduled or manual three-run mobile median for the homepage, résumé, Press and Hall of Fame. Gate structural SEO in the existing fast browser suite. Set a 125 kB compressed budget for shared entry JS and fail if secondary pages request Phaser or the parallax renderer. Establish stable lab baselines before setting per-route LCP/CLS regression limits. Treat third-party reCAPTCHA and network variance separately. Use PageSpeed Insights field data for the 2.5 s LCP, 200 ms INP and 0.1 CLS goals. A CI package and workflow have not been added.

## Phase 2 Core Web Vitals

- [x] Compare repeated, matched mobile Lighthouse runs for all five public routes and preserve Phase 1 evidence.
- [x] Trace actual LCP candidates, tighten first-load resource priorities, and validate standalone bundle isolation and opening-art budgets.
- [x] Verify Hall of Fame rankings, pagination, summary aggregation and private-field exclusion in local Laravel tests.
- [x] Complete the full six-project browser matrix and review targeted rechecks.
- [ ] Resolve or accept the documented browser regression findings. Re-run any failing cases on the exact candidate in a clean, appropriately provisioned environment.
- [ ] Complete the [physical-device acceptance sequence](core-web-vitals-optimization.md#browser-and-physical-device-release-checks) on iPhone, iPad and Android hardware.
- [ ] Confirm SiteGround edge behavior, complete the authenticated webmaster and preview checks, and approve release explicitly.
