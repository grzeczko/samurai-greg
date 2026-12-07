# Regional analytics policy proposal

Reviewed December 7, 2026. See the [proposed US pilot](us-analytics-pilot.md) for the Tennessee assessment and activation settings. The release configuration has an empty allowlist. Any addition requires founder approval for the actual Google Analytics configuration and verified hosting support for the relevant jurisdiction. This assessment informs that review.

| Jurisdiction | Proposed outcome | Basis and sources |
| --- | --- | --- |
| EU and EEA | Affirmative choice | National ePrivacy rules govern device storage. GDPR separately governs personal data. Narrow audience measurement exemptions exist, and this GA4 setup has no verified exemption. [CJEU Planet49](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:62017CJ0673), [CNIL guidance](https://www.cnil.fr/fr/node/677) |
| United Kingdom | Affirmative choice | PECR's statistical purposes exception requires clear information, a simple free objection and limits on individual tracking, third-party use and retention. Personal data remains subject to UK GDPR. The current property has not been verified against the exception. [ICO guidance](https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/guidance-on-the-use-of-storage-and-access-technologies/what-are-the-exceptions/) |
| Switzerland | Affirmative choice | Review device-storage disclosure and refusal rules, FADP proportionality, transparency and profiling obligations, and applicable Google terms. [FDPIC cookie guidelines](https://www.edoeb.admin.ch/en/cookie-guidelines-updated-version) |
| Oregon | Candidate for a limited default-on pilot, subject to review. Affirmative choice until approval. | Confirm OCPA applicability, controller/processor terms, handling of minors and sensitive data, and disclosure and opt-out rights. Oregon recognizes universal opt-outs for covered processing such as sale and targeted advertising. Review the limits of inferring residency from network location. [Oregon DOJ](https://www.doj.state.or.us/consumer-protection/id-theft-data-breaches/privacy/privacy-law-faqs-for-consumers/), [FTC COPPA FAQ](https://www.ftc.gov/business-guidance/resources/complying-coppa-frequently-asked-questions) |
| California, Colorado, Connecticut, Texas and all other US jurisdictions | Affirmative choice pending state-by-state assessment | Laws vary by threshold, consumer rights, minors and sensitive-data rules. California, Colorado and Connecticut enforce applicable universal opt-outs. Texas has distinct small-business and sensitive-data provisions. Assess Google account sharing, processor terms, destinations and whether processing constitutes sale, sharing or targeted advertising. Country-level classification is insufficient. [CA, CO and CT joint enforcement](https://cppa.ca.gov/announcements/2025/20250909.html), [Colorado AG](https://coag.gov/opt-out/), [Texas AG](https://www.texasattorneygeneral.gov/consumer-protection/file-consumer-complaint/consumer-privacy-rights/texas-data-privacy-and-security-act) |
| Canada, including Québec | Affirmative choice | Federal and provincial frameworks distinguish express and implied meaningful consent. Québec's identification, location and profiling technology rules merit separate review. [OPC guidance](https://www.priv.gc.ca/en/privacy-topics/privacy-for-businesses/appropriate-handling-of-personal-information/collecting-personal-information-and-consent/consent/gl_omc_201805), [Québec private-sector privacy act](https://www.legisquebec.gouv.qc.ca/en/document/cs/p-39.1) |
| Australia, Brazil and Japan | Affirmative choice | Consider Australian overseas disclosure and third-party use, Brazil's conditional legitimate interest for audience measurement and Japan's device-identifier and third-party provision rules. [OAIC](https://www.oaic.gov.au/privacy/privacy-guidance-for-organisations-and-government-agencies/organisations/tracking-pixels-and-privacy-obligations), [Brazil ANPD](https://www.gov.br/anpd/pt-br/centrais-de-conteudo/materiais-educativos-e-publicacoes/guia-orientativo-cookies-e-protecao-de-dados-pessoais.pdf), [Japan PPC](https://www.ppc.go.jp/personalinfo/faq/APPI_QA/) |
| Other, undetermined and unreliable locations | Affirmative choice | No reviewed default is available. IP classification estimates network location and cannot establish legal residence. |

Google's EU User Consent Policy applies when incorporated by a Google product or agreement and addresses legally required device-storage consent and consent to personalized ads for users in the EEA, UK and Switzerland. Basic consent gating continues here. Verify GA4 product links, data sharing, Google Signals, remarketing and retention before a pilot. [Google policy](https://www.google.com/about/company/user-consent-policy/), [Consent mode](https://developers.google.com/tag-platform/security/concepts/consent-mode), [Data Processing Terms](https://business.safety.google/adsprocessorterms/)

## Hosting and data flow

The browser calls `POST /api/privacy-policy` through existing Apache routing to Laravel. The request omits a body, credentials and referrer. The response is private and no-store and carries only a policy outcome and numeric version. Keep it uncached at every shared layer and verify repeated requests with contrasting policy fixtures before production activation. [SiteGround cache documentation](https://www.siteground.com/kb/improve-cache-ratio/)

| Approach | Assessment |
| --- | --- |
| SiteGround GeoIP metadata | Country and subdivision availability and origin trust are unverified for this hosting plan. Keep regional defaults off. |
| Existing reverse proxy | Forwarded addresses and any geographic HTTP headers need a verified trust chain. Laravel reads neither for this policy. |
| Local IP-to-region database | Preferred classification at a trusted origin or controlled edge. Use a maintained country/subdivision database with verified IPv4 and IPv6 input, suppress uncertain, missing, stale or placeholder results, avoid storing IPs for the lookup, and keep database files outside public paths. |
| Same-origin PHP endpoint | Implemented. Reads only origin server variables `ANALYTICS_GEO_COUNTRY` and `ANALYTICS_GEO_REGION`. These must be configured independently of incoming HTTP headers. If SiteGround cannot provide this, retain opt-in or introduce an operator-controlled edge with a protected origin path. |

Use uppercase ISO country codes, with the uppercase state or province suffix for US and CA policy, such as `US-OR`. The site's policies stay separate from event validation and routing. The lookup result is excluded from analytics.

## Precedence

| Order | Outcome |
| --- | --- |
| 1. Collection disabled | The frontend build switch prevents all tag initialization. A successful server disable also stops collection. |
| 2. Browser privacy signal | Site-wide GPC via browser API or request header, and voluntary browser DNT, override analytics permission. GPC and DNT are distinct signals. |
| 3. Explicit rejection | Always blocks analytics, including approved regional defaults. |
| 4. Pending policy | Collection waits while the app renders. |
| 5. Explicit acceptance | Enables collection after resolution, including the affirmative-choice fallback. |
| 6. Approved default and writable preference storage | Enables collection without storing acceptance. |
| 7. Missing or unsuitable policy | Affirmative choice. A choice can be kept for the current document when browser storage is inaccessible. |

The lookup has a one-second deadline, including response parsing. It is evaluated on document entry, browser back-forward cache restoration and return to a tab after five minutes. Analytics pauses during re-checks and drops pending events. An unchanged permission does not repeat the page view. A location change while a document stays open may only take effect at the next re-check.

## Activation and rollback

1. Review the matrix, provider settings and the privacy notice. Confirm actual event/user-level retention and reset behavior in the GA4 property. The proposed notice refers to the property setting until the actual duration is verified.
2. Release first with `ANALYTICS_REGIONAL_DEFAULTS=false` and an empty `ANALYTICS_APPROVED_JURISDICTIONS`. Use a private staging route to verify origin-derived geolocation, forged-header handling, absent state data, shared cache behavior and browser interactions. Keep the GA4 ID and frontend environment payload unchanged.
3. After approval, use the existing Laravel environment and config-cache release flow to set `ANALYTICS_REGIONAL_DEFAULTS=true`, list only the approved ISO jurisdictions in comma-separated `ANALYTICS_APPROVED_JURISDICTIONS`, and increment `ANALYTICS_POLICY_VERSION` (one to eight digits). Check each approved policy and the unknown policy through the production proxy.
4. To roll back to worldwide opt-in, set the regional switch to false, clear the allowlist, increment the version and rebuild Laravel's config cache. Check previously opened tabs after re-check and confirm the endpoint remains uncached.
5. To stop all collection, set `ANALYTICS_ENABLED=false` on Laravel, refresh its config cache and deploy a build with the independent GitHub Actions variable `VITE_GA_DISABLED=true`. The server switch depends on a successful lookup. The build switch prevents initialization even when the endpoint is unavailable. Verify fresh HTML after a cache purge if needed. Previously opened documents pick up server disable on re-check and the build switch on reload. Restore the switches to resume the approved policy.
