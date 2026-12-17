# Taym’s App

One family, one Next.js deployment on Vercel, one Supabase project. Node 24 and npm with a committed lockfile. No background jobs in the web deployment.

| Area | Entry point | Data boundary |
| --- | --- | --- |
| Shared | / and /login | Supabase Auth, family_members and a single readable child_name preference |
| School | /school-v2 | Read-only plans and items, per-user progress, school_snapshot for one consistent week |
| Library | /books | Shared reading_books, private book-covers, record_reading_page for conditional page updates |
| Quest | /quest | Local catalog and art, family-checked /api/quest, service-only quest_progress |

The four-digit admin lock works offline on an already loaded page. An adult must set and confirm the PIN in each browser or installed app before handing the device to a child. The keypad uses buttons to keep the system keyboard closed. Only a salted verifier is stored locally for the signed-in user. Clearing site data resets enrollment and signs the device out. The unlocked state persists across reloads and tabs. A locked Quest route redirects home and the Quest bundle is loaded only after the client gate passes. Each API verifies its own authorization. Badge reviews require online password confirmation. The separate six-digit family login uses a service-only row lock, five failures and a 15-minute cooldown. Email sign-in remains available.

Public signup is off. In Supabase Auth keep email login and magic links enabled and require recent sign-in for password changes. An email invitation creates an identity only. Access to family data requires explicit membership. All members currently share the same capabilities. Before adding accounts with different permissions, define those permissions on the server and in RLS. The local admin PIN cannot identify the builder.

## Opening an app

The launcher prepares the current School snapshot and Library shelf after a short idle period, or on selection. A signed-in session can reuse a read for 15 seconds. Writes invalidate or refresh it, and returning from the background refreshes the open week or shelf. Pull-to-refresh starts a new session cache. Keep history, personal photos and Quest progress out of persistent caches.

Library renders rows before photo signing finishes. Signed links are reused in memory for up to 50 minutes within their one-hour lifetime while paths are unchanged. Only the first shelf pages warm public catalog art. Other pages load at lower priority. Unlocked Quest draws from its bundled catalog independently of the progress request.

## Local work

Use npm ci and npm run dev. The service role key stays on the server. Public connection overrides and required variables are listed in .env.example. Point local testing at disposable data. Production credentials must never enter previews. Run npm run check and npm audit before a release.

The isolated browser test uses a local HTTP fixture. With Chromium installed, run the following from the repository in a disposable checkout. Rebuild without test variables before using the checkout normally.

```sh
export NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:4321 NEXT_PUBLIC_SUPABASE_KEY=public-test
export SUPABASE_SERVICE_ROLE_KEY=server-test
npm run build
npm start -- -H 127.0.0.1 -p 3210
```

In another terminal run `CHROME_PATH=/path/to/chromium node tests/browser.mjs`. This tests the production bundle and real route handlers against synthetic data. It cannot validate hosted credentials.

## Database and release

On an empty Supabase project apply db/core.sql, db/010_reading_books.sql, db/011_school_v2.sql, db/quest.sql and db/platform.sql in order. Provision family membership explicitly for an existing Auth user. PIN is optional. Restrict access to the service role and use a bcrypt digest of the hex SHA-256 of the six digits, a colon and the first family UUID. Never put a real PIN into a migration. The existing project has its own applied history. Never replay the bootstrap there.

On a disposable fresh bootstrap run `psql -v ON_ERROR_STOP=1 -f tests/access.sql` with the database owner connection. It tests two synthetic identities, PIN lockout, protected reads and writes, and conflicting Library updates inside a rolled-back transaction.

The one-time db/retire.sql is only for the original database after its recovery checkpoint and application cutover. Historical school rows are preserved in the private school_history archive with source paths to the original private documents. No UI or automation depends on that archive.

Release from main after testing the exact Git tree. Verify the Vercel deployment SHA and production alias, sign-in, denied requests, current and previous weeks, progress, covers and Quest relock. For a code regression restore a compatible deployment. Once obsolete tables are retired, roll forward or restore the matching database checkpoint before reverting across that boundary.

## School ingestion

The saved MySchool 2.0 Import automation checks the official Drive folder Thursday through Saturday at 18:00 Riyadh time. Follow rules/myschool-v2.md and AGENTS.md. It owns plans and items only. Preserve stable item IDs, manual overrides, source revision and review comments. Progress belongs exclusively to the signed-in user. The dashboard selects the next Sunday when its plan exists, otherwise the current Sunday. Deadlines and assessment dates can cross plan boundaries.
