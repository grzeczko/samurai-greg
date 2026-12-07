# Production analytics policy

Google Analytics requires affirmative consent worldwide. The regional activation effort is closed. SiteGround does not provide trusted country and subdivision data for this deployment. The [closed US pilot assessment](us-analytics-pilot.md) records the earlier review.

The browser checks policy via a same-origin `POST /api/privacy-policy`. The response is private and no-store. The production policy returns `consent_required` with version `1` for ordinary requests and `privacy_signal` when it receives Global Privacy Control. The browser also honors Do Not Track. Keep the route uncached. An unavailable or unsuitable policy falls back to requiring an affirmative choice.

## Permission precedence

1. A collection disable prevents tag initialization once applied.
2. Global Privacy Control and Do Not Track override a saved acceptance.
3. A saved rejection blocks collection. The site waits for policy resolution without blocking navigation.
4. An applicable explicit acceptance permits collection. Visitors can withdraw through the footer link or the privacy page.

The lookup has a one-second deadline, including response parsing. It is evaluated on document entry, browser back-forward cache restoration, and return to a tab after five minutes. Analytics pauses during re-checks and drops pending events. An unchanged permission does not repeat the page view.

## Production configuration

The deployment expects these four explicit settings in the complete production environment secret `LARAVEL_ENV_FILE`.

```dotenv
ANALYTICS_ENABLED=true
ANALYTICS_REGIONAL_DEFAULTS=false
ANALYTICS_POLICY_VERSION=1
ANALYTICS_APPROVED_JURISDICTIONS=
```

Edit these keys in the authoritative Laravel payload, preserving unrelated values and the existing frontend Measurement ID. GitHub exposes secret metadata only. Before updating the production secret, an authorized operator can validate the complete file locally from the repository root after installing the locked backend Composer dependencies:

```sh
php .github/scripts/verify-worldwide-ga4-opt-in.php /secure/path/to/production-env
```

The deployment runs the same check on the runner's restricted temporary file before SSH or production writes. The runner uses PHP 8.4 to install Laravel's locked Composer dependencies and use the same dotenv parser as Laravel. A missing or incorrect setting stops the release. The check reports pass/fail and the name of a failing analytics key without printing values or parser details. This gate protects releases through the workflow. Direct server configuration changes are outside it.

After an authorized deployment, check that the live policy still returns `consent_required` version `1`, responds to GPC, and is never served from a shared cache. Confirm that the tag starts after acceptance, and that rejection and withdrawal stop collection. To pause analytics through the normal release workflow, set the separate GitHub Actions variable `VITE_GA_DISABLED=true` while preserving the four Laravel values. Previously loaded documents need a reload to pick up the build switch.

## Historical jurisdiction review

The assessments below were recorded during the closed investigation. No regional exceptions were adopted.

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

Google's EU User Consent Policy applies when incorporated by a Google product or agreement and addresses legally required device-storage consent and consent to personalized ads for users in the EEA, UK and Switzerland. Basic consent gating continues here. Keep GA4 product links, data sharing, Google Signals, remarketing and retention aligned with the approved configuration. [Google policy](https://www.google.com/about/company/user-consent-policy/), [Consent mode](https://developers.google.com/tag-platform/security/concepts/consent-mode), [Data Processing Terms](https://business.safety.google/adsprocessorterms/)
