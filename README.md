# لقب‌گذار | Laqabgozar

A Persian RTL party game: a host creates a room, friends join by QR/code in any browser, everyone votes secretly, and the game assigns each player a shareable title.

## Architecture

- Web app: React + TanStack Start, Persian RTL interface.
- Android host app: Capacitor Android shell, installable APK. It opens the hosted web app; guests join through a browser and do not install anything.
- Backend: TanStack Start server route `/api/game`.
- Database: PostgreSQL (Neon-compatible), reusing the schema supplied in the archive.
- Realtime: 1.8-second polling; the API exposes only vote counts and each player's own vote, never other players' ballots.
- Free content: three JSON packs (friends, family, travel), 20 questions each.

The original ZIP contained the question/title rules and a partial database scaffold, but no complete game screens or working room API. Those missing pieces are added here.

## Local development

Use Node.js 22+. Run `npm install`, then `npm run dev`. The local PGlite fallback is suitable for preview; use PostgreSQL for persistent multiplayer.

## Production deployment

Deploy the repository as a Vercel project. Set `DATABASE_URL` in the Vercel Production environment to a PostgreSQL connection string (Neon is a good fit). The build applies the room schema and capacity migrations automatically.

For the GitHub **Deploy Web** workflow, add repository secrets:

- `VERCEL_TOKEN`
- `VERCEL_ORG_ID`
- `VERCEL_PROJECT_ID`
- `DATABASE_URL`

Set `CRON_SECRET` in Vercel to a long random value. The hourly Vercel Cron endpoint `/api/cleanup` removes rooms after their 24-hour expiry; create requests also purge expired rooms.

## Android APK and release

Run **Build Android APK** in GitHub Actions and enter the deployed HTTPS web URL. The workflow generates the Capacitor Android project, builds an installable debug-signed APK and uploads it as an artifact. Push a tag such as `v1.0.0` (and set repository variable `APP_WEB_URL`) to publish a GitHub Release.

The debug-signed APK can be installed directly for testing. Google Play distribution requires a private release keystore and Play Console setup; do not commit signing keys.
