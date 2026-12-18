# Runtime verification

## Synthetic benchmark

The production build of bd740e7 was compared with the Phase 1 candidate on Linux x64, Node 24.24.0 and headless Chromium 158.0.8127.0. Run `PROFILE=45 npm run verify` on a quiet host. The harness in tests/profile.mjs can also run against the original fixture build. Each scenario uses five fresh 820 × 1180 touch contexts, a fresh email login and a shared Next process. A new context resets the client cache. Signing keys can be warm on the server. One lesson, one synthetic private SVG and 12 catalog-only books exercise the request graph. External HTTPS attempts are intercepted and aborted. This disables the browser HTTP cache. The Next server is local and the API fixture adds 45 ms per non-preflight call. No bandwidth or CPU throttling.

Values are milliseconds, median (min–max). The clock starts on scripted click and stops on populated text. “Image” includes decoding the private fixture. Repeat means returning via Home and selecting the shelf again. Prepared means a first visit after 1.2 seconds on Home. These are development measurements, not device or hosted expectations.

| Journey | Original | Candidate |
| --- | ---: | ---: |
| Login to Home, immediate Library cohort | 248 (226–262) | 191 (174–614) |
| Library, immediate | 134 (113–169) | 123 (111–384) |
| Library, immediate image | 221 (203–253) | 217 (198–501) |
| Library, repeat | 25 (18–26) | 29 (23–100) |
| School, immediate | 128 (123–178) | 120 (113–353) |
| Library, prepared | 62 (53–66) | 113 (94–167) |
| Library, prepared image | 110 (97–121) | 200 (185–234) |
| School, prepared | 65 (60–84) | 105 (101–178) |

Idle Home transferred 474,283 → 281,880 measured bytes. Library and School through 500 ms after readiness transferred 474,283 → 324,691 and 474,283 → 341,739 respectively. Resource Timing excludes cross-origin bodies without timing permission. These sums omit provider and server traffic. Immediate Library attempted 17 catalog loads originally, prepared Library 22 and prepared School 5. All fell to zero in that candidate. A subsequent owner decision restored direct catalog images inside Library only. The zero-request requirement still applies to Home and School. Prepared launches spend more time after the tap because the original paid for both apps and exposed catalog IDs during idle time. Repeat visits still benefit from recent reads. One slow sample can move a range substantially. No percentile claim. Maximum observed layout shift sum below 0.001 in both sets. Long tasks peaked at two in the candidate. Visual comparison of both tablet screens retained layout, colors and content with small font rasterization differences.

A second candidate-only check (`PROFILE=220 SAMPLES=2`) gave immediate Library content at 283–292 ms and its image at 730–733 ms, School at 297–331 ms. This illustrates the serial row → signed path → image chain. A single rendition avoids multiple uploads and references. Larger real photos need a device check. Timings do not quantify power consumption, sustained heap growth, frame pacing, full hosted latency or real-device controls. Review each separately before making product promises.

The build budgets measure gzip bytes of unique layout plus entry chunks and separate lazy chunks. Initial measured entry sizes in bytes were 228299 Home, 184150 login, 238321 School, 241600 Library and 185955 Quest. Quest and scanner lazy chunks were 54187 and 113759. Small allowances cover build variance. Review changed code and repeat profiles before raising limits.

## Operations

| Owner | Scope and behavior | Failure or retirement |
| --- | --- | --- |
| Vercel | main production, Git previews, Node 24. SUPABASE_SERVICE_ROLE_KEY belongs to production server handlers only. NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_KEY override the public connection for isolated local use. VERCEL_ENV selects a disconnected preview. | A preview uses the synthetic build gate. Its deployed UI cannot log into the family backend. Keep production secrets out of PR jobs and preview scopes. |
| GitHub | Verify on pull requests and main. Read-only checkout, no persisted Git credentials. Vercel independently runs verify before the deployable build. | Inspect both checks. A repository admin can change configuration. Maintain the owner recovery route and require both statuses wherever the provider allows. |
| Supabase | Auth, RLS, database and private book-covers. Keep signup disabled, password reauthentication enabled and membership explicit. Validate signed claims for routing and recheck identity and membership on privileged APIs. | A routed session can remain valid until token expiry. The device lock is a convenience control. An adult must enroll first on a new or cleared device. No permissions derive from the cookie. |
| Library | Explicit metadata discovery through Open Library and Google Books. For matched books without private photos, Library alone displays images from covers.openlibrary.org directly by cover ID. No third-party images are copied to storage. Locally decoded photos are re-encoded to JPEG and verified via authenticated readback before linking. | Lookup failure permits manual entry. Preserve metadata and original uploads. A failed catalog image shows the existing book symbol. Remove catalogCover in the Library page to retire image requests. Do not infer reuse rights from a catalog identifier. |
| School | One RLS snapshot with relevant progress versions, conditional atomic updates, Riyadh dates. The separate ChatGPT import uses Drive and Supabase only. | A stale mutation rolls back and refreshes. Inspect the automation message and PDF revision after each contract change. Scheduling remains in the saved task. |
| Quest | Bundled catalog, lazy artwork and service-only progress. Exactly one open adventure. | Use the existing online review handler. Keep the DB constraint until all writers are retired. |
| Build | Pinned Nunito and IBM Plex Sans Arabic prevent dependence on a remote CSS response. | If changing source, compare glyphs and layout in both languages. |

## Release and recovery

1. Check main, branch head, alias SHA, environment scopes, live definitions, current backups and concurrent edits. Test with synthetic identities. Compare the read-only db/check.sql report to tests/database.mjs. Investigate differences without deleting unknown objects.
2. Apply db/runtime.sql once after platform.sql. The existing snapshot signature and completion field remain compatible. The book revision trigger protects edits against concurrent changes. Keep the new procedure and column when restoring the older client. If needed, restore the original snapshot body with CREATE OR REPLACE from platform.sql only after retiring the new client. Never replay a bootstrap on production.
3. For any private photo repair, verify image bytes, rights, identity and the original row first. Keep the reviewed mapping privately outside Git. Bind the empty array in db/cover-repair.sql only to verified v1 paths with an exact book ID, revision and undo=false. Review one record, reconcile all fields, rerun and check zero changes, then proceed in small batches. Undo uses the same path, current verified post-write revision and undo=true. Stop on concurrent edits. Neither path deletes objects. Do not purge unlinked uploads without a recoverable copy and a second reference check.
4. Merge only a current verified PR. Check the Vercel build log for the complete gate and second production build, match the alias to the merge commit and compare its tree with the tested head. Smoke-test denied routes, current and previous School data, photos and locked Quest. Leave locked. On regression restore the last compatible healthy deployment, preserve subsequent writes and fix forward.
5. A disposable one-byte Home limit failed the budget assertion locally and prevented the next command. Restoring the limit passed. The first hosted preview also failed on the remote font loader and never reached production. Bundling the fonts removed that failure. Never push a deliberately broken revision to main.
