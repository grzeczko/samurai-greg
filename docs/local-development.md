# Local development

Use Node.js 22.13 or newer in the Node 22 line and npm. The locked Laravel dependency graph requires PHP 8.4 or newer, with Composer 2 and PDO SQLite. Install the PHP extensions reported by Composer for your platform.

The current public checkout contains the frontend inputs used by the commands below. If a future source distribution moves runtime inputs into a separate bundle, obtain its matching authorized asset revision before running or building the complete frontend.

## Frontend

From the repository root:

```sh
cd frontend
npm ci
cp .env.example .env
VITE_PARALLAX_INTRO=true npm run dev -- --host 127.0.0.1
```

Open `http://127.0.0.1:5173`. The example points at the local Laravel API. Leave the reCAPTCHA site key blank unless you are using a dedicated test integration. The cinematic and core game can run without a backend. A working local API is needed to exercise the ranked lifecycle. The contact delivery path can be exercised with Laravel feature tests.

Build and preview from `frontend/`:

```sh
VITE_PARALLAX_INTRO=true npm run build
VITE_PARALLAX_INTRO=true node tools/verify-parallax-build.mjs
npm run preview -- --host 127.0.0.1
```

## Laravel API

In a separate shell, from the repository root:

```sh
cd backend
composer install
cp .env.example .env
mkdir -p database
touch database/database.sqlite
php artisan key:generate
MAIL_MAILER=log php artisan migrate
MAIL_MAILER=log php artisan serve --host=127.0.0.1 --port=8001
```

Use these copy commands on a fresh checkout. Keep existing local environment files when updating an existing setup. The example uses SQLite and allows the Vite loopback origin. Use only local values in development, and use isolated fixtures when testing contact and leaderboard writes.

The contact and ranking API runs directly through Laravel after Composer installs
its dependencies. The separate Vite scripts in `backend/package.json` build the
Laravel scaffold assets. Run `npm install` and `npm run build` inside `backend/`
when working on those assets.
