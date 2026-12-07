# Google Analytics 4

Samurai Greg measures page visits, story and game milestones, and professional engagement only after visitors affirmatively opt in, worldwide. See the [production analytics policy](analytics-policy.md) for permission precedence and release requirements. The public privacy notice lives at `/privacy`. Its copy and the static HTML fallback come from the same source in `frontend/src/data/privacyNotice.js`.

## Implementation

- `frontend/src/services/analyticsService.js` owns consent, the official Google tag, manual page views, analytics cookie cleanup and delivery. The browser starts in basic consent mode. On mobile, the opening displays a compact consent strip at the bottom of the viewport. The strip leaves room for chapter navigation and yields to the sword sequence and game. The floating strip appears only while an affirmative choice is required. The footer links directly to the inline Analytics Preferences on the privacy page. The app resolves policy asynchronously and loads the tag only when analytics is permitted. The tag runs in a hidden same-origin document with no app router or interactive elements. Its automatic observers stay outside the app document.
- The preference persists in local storage and changes propagate across open tabs. Withdrawal disables the Google tag, drops queued events, denies storage, and deletes accessible first-party `_ga` cookies. The browser keeps the visitor’s preference when storage is available. Accepted events may be briefly queued while the tag loads. Consent changes invalidate pending events and in-flight actions. The app continues normally if the script or collection endpoint is blocked.
- Manual page views use React Router and the existing SEO titles for `/`, `/home`, `/resume`, `/hall-of-fame`, `/press`, `/contact` and `/privacy`. Consecutive observations of the same route count once. Back, forward and revisits across paths count. Hashes, query-only filters, fullscreen, chapters, and game overlays do not change the page-view count. The page open when collection becomes permitted receives the initial view.
- `frontend/src/analytics/pages.js` limits page paths to known routes and permits only explicitly listed UTM values. Internal referrers use known canonical paths without query strings. Listed external referrers use fixed public origins. Unlisted referrals may appear unattributed. The application never adds form data, player details, API tokens, private IDs, user IDs, IP addresses, raw user agents or diagnostic traces to event parameters. The standard Google tag handles its own cookie identifiers, browser metadata and network connection.
- `frontend/src/analytics/schema.js` validates allowed event names, required parameters, numeric ranges and bounded categories. Phaser progression uses the existing React event bridge, and cinematic tracking uses settled chapter navigation and explicit actions. No scroll sampler, frame telemetry, unload event or additional ranking request is used.
- `analytics_storage` follows the effective analytics permission. `ad_storage`, `ad_user_data` and `ad_personalization` always remain denied. Google Signals and ad personalization signals are switched off in code. Keep the property’s equivalent settings off as well. [Google’s basic consent mode](https://developers.google.com/tag-platform/security/concepts/consent-mode) · [Google tag privacy settings](https://developers.google.com/tag-platform/security/guides/privacy)

## Environment and build

1. In GitHub, open repository **Settings → Secrets and variables → Actions → Variables**. After the founder approves the release and reviews the GA4 stream settings below, create the repository variable `VITE_GA_MEASUREMENT_ID`. Use the Measurement ID displayed under **Admin → Data streams → Rzeczko.com — Samurai Greg**.
2. The build step validates and exports the repository variable when supplied. A shell value takes precedence over Vite’s environment files. An existing `VITE_GA_MEASUREMENT_ID` in `FRONTEND_ENV_FILE` also works. If using the secret, add the single line to the complete existing environment file without printing or removing any existing values. The stream ID and Measurement ID are different values.
3. With the variable exported locally for an authorized production-equivalent build, run `npm run build` from `frontend` and check that the public ID exists in compiled JavaScript, for example with `rg -l --fixed-strings "$VITE_GA_MEASUREMENT_ID" dist/assets -g '*.js'`. Check that the initial HTML contains no Google Analytics script. Runtime collection is limited to the production Vite build on `https://rzeczko.com`.
4. Verify the four [required production Laravel settings](analytics-policy.md#production-configuration) before releasing. The workflow checks the staged payload before opening an SSH connection. Use the independent `VITE_GA_DISABLED` build switch to pause collection while retaining the Measurement ID.

Ordinary local development and Vitest disable collection. To exercise analytics in Playwright, start the dedicated test run below. The opt-in mock loads its script and sends collector requests on loopback only. The tests provide the mock script and intercept both collection and external analytics traffic. For a local interactive review, provide `/__analytics-test/gtag.js` and `/__analytics-test/collect` through the isolated preview server. The mock debug output shows only validated parameters.

```sh
cd frontend
npm test
PLAYWRIGHT_PORT=5187 VITE_GA_MOCK=true VITE_RECAPTCHA_SITE_KEY=analytics-fixture \
  npx playwright test analytics.spec.js desktop-fullscreen.spec.js
cd ../backend
php artisan test
```

## Event inventory

Page context accompanies every event. Game progression is measured for attempts that begin with permission and retain it through the measured milestone. A consent change never backfills earlier progress.

| Event | Parameters | Trigger and deduplication |
| --- | --- | --- |
| `page_view` | `page_location`, `page_path`, `page_title`, `page_referrer` | One per public route change and the current page when collection starts. |
| `cinematic_start` | `entry_source`, `rendering_profile` | First deliberate, settled navigation, folio opening, or sword activation within a measured journey. Explicit Replay Intro resets its counters. The static transcript is outside the animated funnel. |
| `chapter_view` | `chapter_number`, `chapter_name` | A deliberately reached chapter settles. Consecutive callbacks are suppressed. Revisits after another stop count. |
| `chapter_read` | `chapter_number`, `chapter_name` | A visitor opens a chapter folio or turns to a different folio with its navigation. |
| `chapter_navigation` | `from_chapter`, `to_chapter`, `navigation_method` | A deliberate transition reaches its destination. Stop 0 is the opening. Methods are `next`, `previous`, `chapter_rail`, `keyboard`, `scroll`, `swipe` and `progress_bar`. |
| `sword_draw` | — | The enabled Draw Your Sword control starts a sequence. The engine rejects repeated activation while that sequence is running. |
| `cinematic_complete` | `chapters_viewed`, `chapters_read`, `elapsed_time_ms` | The sword sequence reaches the completed finale. Once per journey. Counts are distinct measured chapters. |
| `audio_toggle` | `audio_enabled`, `experience` | An explicit toggle changes the soundtrack or game audio preference. Autoplay retries and automatic playback changes are excluded. |
| `game_enter` | `entry_source`, `game_device_type` | Deliberate entry from the cinematic finale, site navigation, epilogue invitation or legacy title. |
| `game_start` | `entry_source`, `game_device_type`, `game_version` | Level 1 activates gameplay and starts its clock. One per attempt. |
| `codex_collected` | `codex_id`, `codex_category`, `codices_collected`, `total_codices` | A valid collectible is recovered. One per codex per attempt. |
| `codex_read` | `codex_id`, `codex_category`, `source_surface` | Collection opens a folio automatically once, or the visitor deliberately opens a recovered folio from the victory screen. Use `victory_codex` for deliberate later readings. |
| `player_death` | `zone_id`, `death_count` | A death increments the game’s death counter. One per counter value per attempt. |
| `boss_encounter` | `elapsed_time_ms`, `codices_collected`, `death_count` | First Demon Samurai encounter during an attempt. |
| `boss_defeated` | `elapsed_time_ms`, `death_count` | Demon Samurai defeat freezes the official timer. One per attempt. |
| `game_complete` | `completion_time_ms`, `death_count`, `codices_collected`, `total_codices`, `game_device_type`, `ranked_eligible` | The player enters the Golden Résumé portal. One per attempt. Eligibility means a ranked verification session is available and the codex requirement is met. The server still adjudicates ranking and registration. |
| `game_replay` | — | The player chooses Play Again. Resets attempt deduplication. |
| `game_exit` | `progression_stage`, `codices_collected`, `elapsed_time_ms` | Best-effort confirmed departure from a live attempt. Closing fullscreen and returning to an opening that preserves the attempt are excluded. Stages are `exploration`, `boss`, `portal`. |
| `fullscreen_toggle` | `fullscreen_enabled`, `experience` | Explicit change to the game’s fullscreen presentation, including its inline-layout fallback. Automatic mobile rotation and route cleanup are excluded. |
| `leaderboard_submit` | `rank`, `completion_time_ms`, `game_device_type` | The run registration request succeeds and the server accepts the run. One per client attempt. |
| `leaderboard_filter` | `selected_device` | The visitor deliberately selects a different device category. |
| `leaderboard_view` | `leaderboard_view`, `selected_device` | Opening the in-game overall rankings or entering/changing a Chronicle view. Background refreshes and pagination are excluded. |
| `resume_download` | `file_format`, `source_surface` | A visitor activates a PDF or DOCX download from the résumé, cinematic opening, game header or victory screen. |
| `share` | `method`, `content_type` | Native share resolves or the clipboard write succeeds. Methods are `native` and `clipboard`. Content is `experience`, `resume` or `achievement`. |
| `generate_lead` | `source_surface` | The contact server confirms delivery, once per successful submission. Submissions with a filled spam honeypot are excluded. |
| `press_article_click` | `publication`, `article_id` | A visitor opens the verified Phaser News feature from the press page or epilogue. |
| `project_link_click` | `project_id`, `source_surface` | A visitor activates a Music Battle X or The Music Hutch link from the résumé or a codex. |

The seven chapters are The Beginning, The Journey, Mastery, Darkness Falls, The Crossroads, The Final Quest and Enter the Game. The site’s device classifier records `desktop`, `mobile` or `tablet`. The Hall of Fame filter adds `all`. Codex groups and death zones use the game’s career areas. Boss deaths use `boss_arena`.

## Founder setup in Google Analytics

### Web stream and enhanced measurement

1. In **Admin → Data collection and modification → Data streams**, open **Rzeczko.com — Samurai Greg** and verify that the stream URL is `https://rzeczko.com`.
2. Open the **Enhanced measurement** gear. Under **Page views**, open **Show advanced settings** and clear **Page changes based on browser history events**. Switch off **Scrolls**, **Outbound clicks**, **Site search**, **Form interactions**, **Video engagement** and **File downloads**. You can also use the master Enhanced measurement switch to turn off the suite. The app already sets `send_page_view: false` for the Google tag’s initial page view. [Enhanced measurement](https://support.google.com/analytics/answer/9216061) · [Manual page views](https://developers.google.com/analytics/devguides/collection/ga4/views)
3. From the stream’s **Configure tag settings → Manage automatic event detection**, review the matching browser history, scrolling, click, search, form, video and file detection switches. Keep application-overlapping switches off. Review **Configure your domains** and Google tag destinations. Keep destinations limited to this Analytics stream and leave cross-domain measurement off. [Google tag settings](https://support.google.com/analytics/answer/12131703)
4. Under the stream’s **Events → Redact data**, keep email redaction on. Consider adding query keys used to carry private identifiers, such as `email`, `token`, `session_id`, `submission_token`, and `recaptcha_token`. This is an added property-side safeguard. [Data redaction](https://support.google.com/analytics/answer/13544947)

### Retention, advertising and filters

1. Open **Admin → Data collection and modification → Data retention**. Review event data retention and **Reset user data on new activity**. Start with **2 months** and reset on new activity off for this portfolio. Confirm the setting and approve the corresponding privacy copy before release. Review the impact on date ranges for Explorations before extending retention. [Data retention](https://support.google.com/analytics/answer/7667196)
2. Under **Data collection**, leave **Google signals** and available ads personalization controls disabled. Review **Product links** and keep Ads and remarketing destinations disconnected. Under **Admin → Account settings → Account details**, review **Data sharing settings** and retain only sharing the founder approves. [Google Signals](https://support.google.com/analytics/answer/9445345) · [Data sharing](https://support.google.com/analytics/answer/1011397)
3. For internal traffic, open **Data streams → web stream → Configure tag settings → Show more → Define internal traffic**. Define the authorized fixed IP rule locally in GA. Open **Admin → Data collection and modification → Data filters → Create filter → Internal Traffic**. Choose **Exclude** and **Testing**. Check the **Test data filter name** dimension in Explore to verify the rule before making it Active. [Internal traffic](https://support.google.com/analytics/answer/10104470)
4. In **Data filters**, create or review **Developer Traffic** with **Exclude**. Use **Testing** to validate how debug-device traffic is identified before switching to **Active**. Active exclusions are prospective and permanent for affected events. [Data filters](https://support.google.com/analytics/answer/12996377)

### Custom definitions

In **Admin → Data display → Custom definitions → Custom dimensions → Create custom dimension**, choose scope **Event** and enter the parameter exactly. Register dimensions that support a report you intend to use. GA4’s built-in Page path, Event name, File name and Device category do not need custom copies. [Custom definitions](https://support.google.com/analytics/answer/12229528)

| Display name | Event parameter | Use |
| --- | --- | --- |
| Chapter number | `chapter_number` | Numeric chapter order in cinematic reports |
| Chapter name | `chapter_name` | Human-readable chapters |
| Chapter navigation method | `navigation_method` | Chapter controls and gestures |
| Cinematic rendering profile | `rendering_profile` | Desktop, mobile or tablet with balanced or low-memory mobile rendering |
| Entry source | `entry_source` | How the cinematic or game was entered |
| Game device type | `game_device_type` | Compare gameplay and registration by the game’s device classifier |
| Codex category | `codex_category` | Compare the five career groups |
| Résumé file format | `file_format` | PDF versus DOCX |
| Interaction source | `source_surface` | Résumé, opening, game header, victory, codex and contact contexts |
| Leaderboard device selection | `selected_device` | Overall and device filter usage |
| Leaderboard view | `leaderboard_view` | In-game overall rankings and Chronicle |
| Ranked eligibility | `ranked_eligible` | Separate eligible and unranked completions |
| Project | `project_id` | Compare visits to each portfolio project |

Under **Custom definitions → Custom metrics → Create custom metric**, use the event parameter and unit below. In reports, filter by event name before comparing metrics whose scope differs by event. [Custom metrics](https://support.google.com/analytics/answer/14239619)

| Event parameter | Unit | Interpretation |
| --- | --- | --- |
| `completion_time_ms` | Milliseconds | Official active run time frozen at boss defeat. Appears on quest completion and successful registration. |
| `elapsed_time_ms` | Milliseconds | Wall clock for cinematic completion. Active run clock for relevant game events. |
| `death_count` | Standard | Cumulative deaths at the measured milestone. Use `game_complete` for deaths per completed attempt. |
| `codices_collected` | Standard | Cumulative codex count at collection, boss encounter, completion, or exit. |
| `chapters_viewed` | Standard | Distinct measured active chapters at cinematic completion. |
| `chapters_read` | Standard | Distinct measured folios opened by the cinematic finale. |

Under **Admin → Data display → Events**, mark `generate_lead`, `resume_download`, `game_complete`, `leaderboard_submit` and `cinematic_complete` as key events. Prioritize lead generation and résumé downloads in the professional report. Use **Key events → New key event** if a name needs to be registered before its first observation.

Under **Admin → Product links → Search Console links → Link**, choose the existing verified Rzeczko.com property and the existing Rzeczko.com web stream. Review and submit. Editor access to GA4 and verified ownership in Search Console are required. If the reports are hidden, publish the Search Console collection from **Reports → Library**. [Link Search Console](https://support.google.com/analytics/answer/10737381)

## Explorations

| Question | Exploration setup |
| --- | --- |
| Cinematic engagement | In **Explore → Free form**, add Event name, Chapter number, Chapter name and Rendering profile. Use Event count and Total users. Filter to `cinematic_start\|chapter_view\|chapter_read\|cinematic_complete\|sword_draw`. In **Path exploration**, use Event name and start at `cinematic_start`. In Free form, compare chapter transitions by navigation method and chapter to distinguish drop-off from intentional skips. |
| Gameplay funnel | In **Explore → Funnel exploration**, define steps with Event name equal to `game_enter`, `game_start`, `codex_collected`, `boss_encounter`, `boss_defeated`, `game_complete`, then `leaderboard_submit`. Use indirectly followed steps and a session-appropriate limit, such as 60 minutes. The first matching collection satisfies the third step. Use an open funnel to account for missing early events, or a closed funnel for users with a measured entry. The funnel begins at game entry from any surface. |
| Device comparison | In Free form, use Game device type as rows and Event name as columns for game starts, completions and registrations. Divide completions by starts for an aggregate rate and use average completion time and death count on `game_complete` only. Use GA4 **Device category** in a separate tab for site-wide browser/device reporting. The two classifiers can differ. |
| Professional engagement | Add Page path, Event name, File format, Interaction source and Project. Use Event count, Total users and Key events. Include `page_view` for `/resume` and `/contact`, and include `resume_download`, `generate_lead`, `project_link_click`, `press_article_click` and `share`. Use separate tabs for page visits and actions if combining the filters hides desired rows. |
| Acquisition | In Free form, use **Session source / medium**, **Session campaign**, and **Landing page**, with Sessions, Engaged sessions and Key events. Compare Google organic, LinkedIn, GitHub, Phaser News, award sites, direct and other recognized referrals. Use Google Search Console reports for organic queries. Untagged unknown referrals can be unattributed under the URL allowlist. |

[Funnel exploration](https://support.google.com/analytics/answer/9327974) · [Path exploration](https://support.google.com/analytics/answer/9317498) · [Explorations setup](https://support.google.com/analytics/answer/7579450)

Use the exact bounded labels in the code. Examples for promotional links:

- LinkedIn profile — `https://rzeczko.com/resume?utm_source=linkedin&utm_medium=social&utm_campaign=portfolio&utm_content=profile`
- GitHub README — `https://rzeczko.com/?utm_source=github&utm_medium=referral&utm_campaign=samurai_greg&utm_content=readme`
- Phaser News coverage — `https://rzeczko.com/?utm_source=phaser_news&utm_medium=referral&utm_campaign=press&utm_content=article`
- Award listing — `https://rzeczko.com/?utm_source=awwwards&utm_medium=referral&utm_campaign=samurai_greg&utm_content=listing`

## Release verification

Use a founder-approved browser session and a fresh profile. In DevTools **Network**, preserve the log and filter for `gtag/js` and `g/collect`. The Network panel remains authoritative for tag traffic in the hidden analytics document. Install the Tag Assistant Chrome extension to detect the tag inside its iframe, then use [Tag Assistant](https://tagassistant.google.com/) to connect to the website and inspect consent and the tag. In **Reports → Realtime**, expand Event count by Event name. In **Admin → Data display → DebugView**, select the test device and inspect event parameters. Tag Assistant attaches a debug signal for its connected session. Verify the debug device and, where applicable, Developer Traffic filter before generating debug traffic on production. If Tag Assistant cannot observe the frame identity or no dedicated debug traffic filter is ready, use the local isolated review for debug work. [DebugView](https://support.google.com/analytics/answer/7201382)

- [ ] Before making a choice, confirm no Google Analytics script or collector requests. Reject Analytics and confirm the absence of requests after reloading and navigating.
- [ ] Accept Analytics. Confirm the Measurement ID matches the approved stream, advertising signals are denied, and only one initial manual page view appears.
- [ ] Visit the résumé, Hall of Fame, press, contact and privacy routes. Use back and forward. Confirm one page view per route transition, the correct title and a sanitized referrer. Change a leaderboard device filter and an overlay or fullscreen state, and confirm there is no extra page view.
- [ ] Exercise a chapter transition, read a folio and draw the sword. Verify the finale event and its measured counts. Open the game from the finale or navigation and verify that entry and gameplay start are separate events.
- [ ] Verify codex, death, boss encounter, defeat and portal completion milestones. Compare the official victory timer with `completion_time_ms`. Verify the résumé download events for both formats and a successful share.
- [ ] Verify registration and contact conversions with mocked or isolated backend endpoints. Use a real production registration or contact submission only when the founder explicitly authorizes that exact test. Check that failed interactions generate no conversion, and verify payloads exclude private fields.
- [ ] Withdraw consent. Check accessible analytics cookies are cleared and no subsequent tag requests occur while navigating, downloading, hiding the tab and reopening pages. Confirm essential rankings and contact processing remain available.
