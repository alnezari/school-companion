# Engineering reset record

Production baseline bec7b0d. The active deployment had 29 application routes including 12 APIs. Its replacement has eight routes including three APIs. Two Vercel crons and six discovery workflows were removed. The retired importer and research schedules were disabled. The current school automation is self-contained.

| Measurement | Baseline | Reset |
| --- | ---: | ---: |
| Runtime packages declared | 10 | 7 |
| First load JS, home | 234 kB | 221 kB |
| First load JS, school | 236 kB | 232 kB |
| First load JS, library | 238 kB | 235 kB |
| First load JS, Quest entry | 564 kB | 180 kB |
| School data requests after authentication | 3 | 1 |

Next production builds report entry sizes. Quest defers its catalog and renders the original art from separate PNG assets. Its entry measurement excludes deferred assets. Local results do not measure Vercel cold starts or real tablet latency. The School snapshot includes selected and review lessons, date-owned work, relevant progress and two plans in one statement. The Library signs the set of private cover paths in one storage request.

The old PIN attempt counter used independent reads and writes and could issue duplicate keys at the lock threshold. A server-only transaction now serializes attempts. Family membership uses an invoker function with self-read RLS. A unique partial index enforces one open Quest adventure across devices. Private storage access stays scoped to family membership. The school source was checked against the already imported revision without rewriting progress.

Validation covers strict TypeScript, Biome, Node tests, dependency audit, fresh schema bootstrap in embedded PostgreSQL with simulated Supabase roles, live database checks, and Chromium with synthetic family data. Test a physical device and hosted family login separately. Do not store live session material in the repository.
