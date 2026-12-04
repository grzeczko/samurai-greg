# SiteGround Deployment

This project deploys `main` to the SiteGround production account for `rzeczko.com`.

## Target Layout

```text
/home/customer/www/rzeczko.com
├── public_html/   # React/Vite build output
└── backend/       # Laravel application
```

The frontend is built in GitHub Actions and synced into `public_html`. The Laravel app is synced into `backend`, while Composer dependencies are installed on SiteGround.

## Required GitHub Secrets

Create these secrets in the GitHub repository or production environment:

| Secret | Value |
| --- | --- |
| `SSH_HOST` | SiteGround SSH host |
| `SSH_USER` | SiteGround SSH user |
| `SSH_KEY` | Private SSH key with access to the SiteGround account |
| `SSH_PORT` | SiteGround SSH port |
| `SITE_ROOT` | `/home/customer/www/rzeczko.com` |
| `FRONTEND_ENV_FILE` | Full contents of `frontend/.env` for production |
| `LARAVEL_ENV_FILE` | Full contents of `backend/.env` for production |

Do not commit production `.env` files. Store the complete file contents in the two environment-file secrets.

## Frontend Environment

Use the clean API URL when the SiteGround rewrite is enabled:

```env
VITE_CONTACT_API_URL=https://rzeczko.com/api/contact
VITE_RECAPTCHA_SITE_KEY=your_recaptcha_site_key
```

The workflow writes this secret to `frontend/.env` only inside the GitHub Actions runner before `npm run build`.

## Laravel Environment

The backend secret should contain a production Laravel `.env`, including:

```env
APP_ENV=production
APP_DEBUG=false
APP_URL=https://rzeczko.com
FRONTEND_URL=https://rzeczko.com
FRONTEND_URLS=https://rzeczko.com,https://www.rzeczko.com
RECAPTCHA_SECRET_KEY=your_recaptcha_secret
MAIL_MAILER=smtp
CONTACT_TO_EMAIL=you@example.com
```

Make sure `APP_KEY` is set before the first deployment. Generate one locally with:

```bash
cd backend
php artisan key:generate --show
```

The workflow uploads the Laravel env secret as a temporary deploy payload and overwrites `$SITE_ROOT/backend/.env` on every deploy. The GitHub secret `LARAVEL_ENV_FILE` is the source of truth for the production Laravel environment.

For Hall of Fame IP collection, leave `TRUSTED_PROXIES` unset when Apache passes the visitor address as `REMOTE_ADDR`. If Laravel receives a reverse proxy address as `REMOTE_ADDR`, verify the proxy chain and add only its verified IP addresses or CIDR ranges as a comma-separated `TRUSTED_PROXIES` value in `LARAVEL_ENV_FILE`. Configure the public ingress to overwrite client-supplied `X-Forwarded-For` or append the observed peer address, and ensure any other trusted hop preserves the chain and appends its peer. Laravel uses `X-Forwarded-For` only when the immediate peer is on the allowlist.

Hall of Fame IP addresses are encrypted with Laravel's application encryption key. Restrict production data and key access to authorized administrators. Preserve the key, or retain the previous key through `APP_PREVIOUS_KEYS` when rotating it, so authorized administrators can decrypt stored addresses. The migration retains the column on application rollback.

## What The Workflow Does

`.github/workflows/deploy-siteground.yml` runs on pushes to `main` and through `workflow_dispatch`.

1. Checks out the repository.
2. Sets up Node 22.
3. Installs frontend dependencies with `npm ci`.
4. Writes `frontend/.env` from `FRONTEND_ENV_FILE`.
5. Builds the frontend with `npm run build`.
6. Adds `frontend/dist/.htaccess` for `/api` and React Router fallback handling.
7. Sets up PHP 8.3 and Composer for validation.
8. Writes a temporary backend env payload from `LARAVEL_ENV_FILE` in the runner.
9. Uses rsync over SSH to deploy `frontend/dist/` to `$SITE_ROOT/public_html`.
10. Uses rsync over SSH to deploy `backend/` to `$SITE_ROOT/backend`.
11. Uploads the temporary backend env payload to `$SITE_ROOT/.deploy/backend.env`.
12. SSHes into SiteGround, overwrites `$SITE_ROOT/backend/.env`, verifies non-sensitive mail settings, runs Composer, clears Laravel caches, runs migrations, and rebuilds caches.

## Preserved Server Files

The backend rsync excludes these runtime paths:

- `.env`
- `.env.*`
- `vendor/`
- `node_modules/`
- `storage/`
- `public/storage`
- `database/*.sqlite`

This keeps the server environment file, uploaded files, logs, generated storage content, and Composer dependencies from being deleted by deploys. The workflow recreates required Laravel storage/cache directories if they are missing.

Even though rsync excludes `.env`, the workflow writes the production Laravel `.env` over SSH after the backend files are copied, so secret changes are applied on every deploy without printing the file contents.

The frontend rsync uses `--delete` so old hashed Vite assets are removed from `public_html`, while preserving `.well-known/` and `cgi-bin/`.

## Routing

The generated `public_html/.htaccess` handles two concerns:

- `/api/*` requests are internally routed to `../backend/public/index.php`.
- All non-file, non-directory requests fall back to `index.html` so React Router routes work after refresh.

The frontend contact service defaults to `/api/contact`, so production can use:

```env
VITE_CONTACT_API_URL=https://rzeczko.com/api/contact
```

If SiteGround does not allow the cross-directory rewrite from `public_html` to `../backend/public/index.php`, use one of these fallback hosting shapes:

- Ask SiteGround to point a subdomain such as `api.rzeczko.com` at `$SITE_ROOT/backend/public`, then set `VITE_CONTACT_API_URL=https://api.rzeczko.com/api/contact`.
- Create a supported Apache alias or document-root mapping for Laravel's `public` directory.

Do not expose the full Laravel app directory as a public document root. Only `backend/public` should be web-accessible.

## SEO Operations

The frontend build now publishes these crawl and preview files from `public_html`:

- `https://rzeczko.com/robots.txt`
- `https://rzeczko.com/sitemap.xml`
- `https://rzeczko.com/site.webmanifest`
- `https://rzeczko.com/samurai-greg-og.png`

After deployment, submit the sitemap to Google Search Console and Bing Webmaster Tools:

1. Add and verify the `https://rzeczko.com` property.
2. Submit `https://rzeczko.com/sitemap.xml`.
3. Request reindexing for `/`, `/resume`, and `/contact` after major content changes.

Recommended post-deploy preview checks:

- Facebook Sharing Debugger: `https://developers.facebook.com/tools/debug/`
- LinkedIn Post Inspector: `https://www.linkedin.com/post-inspector/inspect/`
- Twitter Card Validator alternatives or live X/Discord preview checks using `https://rzeczko.com`

Production should enforce a single canonical host on HTTPS. The metadata layer points to the non-`www` domain, so configure any `www.rzeczko.com` hostname to `301` redirect to `https://rzeczko.com`.

## Manual Deploy

Open the GitHub Actions tab, choose **Deploy to SiteGround**, and run the workflow manually. The same workflow also runs automatically after pushes to `main`.

## Mobile Safari stability release

The accepted baseline and rollback revision is `ab542fb04b2677ad9371bbe6386a17af188ce686`. The release changes the cinematic engine only. Balanced and Low-memory each passed ten full replays on a physical iPhone 14 with zero observed foreground WebContent or shared GPU terminations. Physical iPad testing is deferred with founder approval. Native Windows rendering remains unverified.

1. After founder approval, merge `release/mobile-safari-stability` into `main`. The push to `main` starts **Deploy to SiteGround**. Confirm that the workflow runs against the intended merge revision and that the production frontend configuration enables `VITE_PARALLAX_INTRO=true`.
2. Once the workflow succeeds, verify that the public homepage serves the new build. On iPhone Safari, check the cinematic entry, a forward and reverse chapter transition, the sword finale, audio and **Begin the Quest**. Check desktop Full Cinematic and game entry.
3. If rollback is required, revert the release merge or squash commit on `main` through the normal review process. Preserve any later unrelated work. The revert push deploys using the same workflow. Verify the workflow conclusion and confirm the previous cinematic behavior on the public site. The release adds no database migration or server configuration change.

For a frontend-only local preview, build from the release checkout using `VITE_PARALLAX_INTRO=true npm run build` and run `npm run preview -- --host 127.0.0.1` from `frontend`. Production API integration and deployment credentials belong to the hosting environment.
