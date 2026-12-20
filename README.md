# Taym’s App

One family, one Next.js deployment on Vercel, one Supabase project. Node 24 and npm with a committed lockfile. No background jobs in the web deployment.

| Area | Entry point | Data boundary |
| --- | --- | --- |
| Shared | / and /login | Supabase Auth, family_members and the launcher's display constant |
| School | /school-v2 | Read-only plans and items, per-user progress, school_snapshot for one consistent week |
| Library | /books | Shared reading_books, private book-covers, record_reading_page for conditional page updates |
| Quest | /quest | Local catalog and art, family-checked /api/quest, service-only quest_progress |

The four-digit admin lock works offline on an already loaded page. An adult must set and confirm the PIN in each browser or installed app before handing the device to a child. The keypad uses buttons to keep the system keyboard closed. Only a salted verifier is stored locally for the signed-in user. Clearing site data resets enrollment and signs the device out. The unlocked state persists across reloads and tabs. A locked Quest route redirects home and the Quest bundle is loaded only after the client gate passes. Each API verifies its own authorization. The first badge decision requires online password confirmation. A server-issued HttpOnly receipt lets the same account and browser review for up to ten minutes. Lock before handing the tablet back. Changing the unlock epoch, auth cookies or account invalidates the receipt. The separate six-digit family login uses a service-only row lock, five failures and a 15-minute cooldown. Email sign-in remains available.

Public signup is off. In Supabase Auth keep email login and magic links enabled and require recent sign-in for password changes. An email invitation creates an identity only. Access to family data requires explicit membership. All members currently share the same capabilities. Before adding accounts with different permissions, define those permissions on the server and in RLS. The local admin PIN cannot identify the builder.

## Opening an app

The launcher starts the chosen module read on primary pointer down or keyboard activation. The greeting uses the existing product label. The historical child_name entry remains for rollback. A signed-in session can reuse a read for 15 seconds. Writes invalidate or refresh it, and returning from the background refreshes the open week or shelf. Pull-to-refresh starts a new session cache. Keep history, personal photos and Quest progress out of persistent caches.

Library renders rows before photo signing finishes. Signed links are reused in memory for up to 50 minutes within their one-hour lifetime while paths are unchanged. Private photos always take priority. For matched books without an upload, Library displays the Open Library image by numeric cover ID with no referrer. Home never fetches covers. Metadata searches run on explicit lookup. Unavailable images show the existing book symbol. Quest starts the progress read on an unlocked launch, shares it in memory for up to 15 seconds and shows an adventure only after a confirmed response. On failure the visitor can retry. Writes invalidate the read. Its API requests the Seoul region to be near the existing database. Remove the route's preferredRegion export to restore the project default.

School opens Google Drive previews only when someone taps an attachment. A Drive link remains available for sign-in or an unsupported preview. The app never proxies a file or changes sharing. Reverting WeekAttachment to a plain Drive link removes the embed. No new storage, infrastructure or scheduler changes are required.

## Local work and release gates

Use the Node version in .nvmrc on Linux x64, with npm and the optional native packages enabled. Run `npm ci --ignore-scripts`, then `npm run verify` (also `npm run check`). For edits use `npm run quick`. The full command scans source, lints, typechecks, runs unit tests and npm audit, boots PostgreSQL in memory twice including an upgrade, builds a production fixture in a temporary directory, checks gzip budgets and runs touch journeys against local synthetic APIs. Ports 3210 and 4321 must be free. Network access is needed for npm. Font files ship with the pinned Fontsource packages. No secrets or database setup needed. PGlite and the Chromium dev package provide disposable PostgreSQL with pgcrypto and Linux Chromium. Replace either only with equivalent CI coverage. Set CHROME_PATH for a compatible installed browser. Use `PROFILE=45 npm run verify` for navigation timings.

GitHub Actions also installs the pinned Playwright WebKit build on pull requests and main. To reproduce on Ubuntu run `node node_modules/playwright-core/cli.js install --with-deps webkit` then `TEST_WEBKIT=1 npm run verify`. A requested engine must succeed. See [measurements and operations](docs/runtime.md).

The fixture never writes the release build. Vercel installs the lockfile, runs the same checks, then builds the actual app and rechecks budgets. A failed command must prevent that build from becoming live. The configuration is versioned, so an owner can still change it. Keep production variables out of previews. For development use `npm run dev` with disposable overrides from .env.example.

## Database and release

On an empty Supabase project apply db/core.sql, db/010_reading_books.sql, db/011_school_v2.sql, db/quest.sql, db/platform.sql, db/runtime.sql and db/home-routine.sql in order. Provision family membership explicitly for an existing Auth user. PIN is optional. Restrict access to the service role and use a bcrypt digest of the hex SHA-256 of the six digits, a colon and the first family UUID. Never put a real PIN into a migration. The existing project has its own applied history. Never replay the bootstrap there.

On a disposable fresh bootstrap run `psql -v ON_ERROR_STOP=1 -f tests/access.sql` with the database owner connection. It tests two synthetic identities, PIN lockout, protected reads and writes, and conflicting Library updates inside a rolled-back transaction.

The one-time db/retire.sql is only for the original database after its recovery checkpoint and application cutover. Historical school rows are preserved in the private school_history archive with source paths to the original private documents. No UI or automation depends on that archive.

Release from main after testing the exact Git tree. Verify the Vercel deployment SHA and production alias, sign-in, denied requests, current and previous weeks, progress, covers and Quest relock. For a code regression restore a compatible deployment. Once obsolete tables are retired, roll forward or restore the matching database checkpoint before reverting across that boundary.

## School ingestion

The saved MySchool 2.0 Import automation checks the official Drive folder Thursday through Saturday at 18:00 Riyadh time. Follow rules/myschool-v2.md and AGENTS.md. It owns plans and items only. Preserve stable item IDs, manual overrides, source revision and review comments. Progress belongs exclusively to the signed-in user. The dashboard selects the next Sunday when its plan exists, otherwise the current Sunday. Deadlines and assessment dates can cross plan boundaries.

## Home routine

Home reads one daily template and the latest day's checks for the signed-in family account from home_routine. Keep real schedules out of source control. The existing parent lock reveals a pencil for the editor and enables tapping the clock for temporary local previews. Simulated checks never write to the database. Schedule edits always save to the real account. Lock or choose Live time to clear preview checks. The parent lock remains a device preference. RLS enforces account ownership independently.

Start times repeat daily in Riyadh time. They are fixed reminders, including prayer slots. Moving a row exchanges start times. A completion stays attached to its activity ID. Free time lasts until the next enabled start. The date boundary resets displayed checks and the next write replaces the prior day's checks. Home rechecks on focus or reconnect. Writes compare revisions and roll back on failure. Retry refreshes the schedule. Removing the launcher feature needs no data deletion. Keep the table during rollback and export any needed templates before retiring it.

## Today's discovery pilot

One short question connected to everyday life, one idea a seven-year-old can grasp and something to notice. Choose useful surprises without a fixed syllabus, trivia quota or chain of prerequisite checks. Review both languages. The explanation must stand alone.

The launcher cycles three handpicked examples by Riyadh date until replaced. Unlock and open the card to preview any example without changing completion. Only the most recent completion date is kept per account on this browser. No history, database writes, scheduler, media proxy, uploads or points. Home uses local Fluent illustrations. Opening the story loads one image without a referrer from Unsplash or NASA and uses the existing pilot if it fails. Watch streams the original NASA or NOAA file on tap. English clips are optional. Listen prefers enhanced local system voices and stops on exit. Remove Discovery and its import from app/page.tsx to retire these requests.

Sources: [NOAA water cycle](https://oceantoday.noaa.gov/watercycle/), [NASA Moon phases](https://science.nasa.gov/moon/moon-phases/), [NOAA ocean waves](https://oceantoday.noaa.gov/fullmoon-whydoestheoceanhavewaves/).
