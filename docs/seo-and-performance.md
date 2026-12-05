# SEO, performance and accessibility

The build emits page-specific HTML for the homepage, résumé, Press & Recognition, Hall of Fame, contact and the legacy portfolio route. Route metadata includes titles, descriptions, canonical URLs and Open Graph and social card data. Structured data describes the person, website and applicable page content. The canonical public domain is `https://rzeczko.com`. Crawl policy is published in [robots.txt](../frontend/public/robots.txt), with the legacy gateway marked noindex and canonical routes listed in [the generated sitemap](https://rzeczko.com/sitemap.xml).

The initial HTML exposes the story transcript and résumé content without requiring JavaScript. The interactive chapter controls, gameplay and live leaderboard load in the browser. Non-game routes can be read without loading Phaser. The game and cinematic are split into lazy chunks, while responsive artwork, font subsets and scene-level loading reduce work during the initial render.

Keyboard focus, accessible labels, semantic headings, controlled dialogs, reduced-motion handling and readable text paths are part of the experience. Test these paths alongside the visual presentation.

For a performance comparison, build with the production cinematic enabled and use the same browser, viewport, throttling, cache policy and commit on each run. Measure cold loads per route across multiple runs and inspect network requests, long tasks, layout shifts and lazy chunks in the browser. Report the test conditions and median results. Validate mobile memory and responsiveness on physical devices when testing changes to artwork or canvas lifecycle.
