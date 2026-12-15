# Explore Activities rebuild
Status: approved UX direction; isolated development branch; not deployed.
## Product
Arabic RTL, existing launcher route /parent/explore, shared bg-kid, font-display, kidBtn and teal accent. Compact horizontal cards, swipeable verified photos, activity tags, road distance and minutes, icon-only directions/call/website, favorites, expandable accessible bottom sheet. Search by name/activity; category selection displays cached records immediately and requests refresh if stale once a real worker exists. Unknown data stays unknown. No registration, workflow statuses or cross-module integration.
## Existing interfaces
GET /api/explore uses authenticated explore_family_catalog RPC. POST saves family decisions via explore_family_save_decision. Keep shortlisted/undecided as favorite mapping; do not overwrite parked/rejected or corrections automatically. Existing /api/explore/research only queues work for next scheduler run; it is NOT live search. Existing UI uses straight-line distance; remove it from driving display. Existing schema has one image URL; gallery and route data need verified additions. Never expose private origin to public routing demo or commit it.
## Data proof
Astra swim_probe.py demonstrates Habhab directory discovery, branch-specific official/third-party extraction, checking image bytes and OSRM matrix for three known sample branches. It uses a public landmark, hardcoded coordinates for two branches, JPEG-only validation and a public test endpoint. Generalize through source adapters, stable branch identity, evidence, permitted photo URLs, verified coordinates and approved routing provider. Verify live output first. No generic photos or fabricated routes. Preserve missing fields. Source permissions and production routing quotas/privacy must be resolved before deployment.
## Gates
1. Isolated UI using existing authenticated catalog; honest missing fields.
2. Live swimming proof: verify actual photos, branch pins, contacts, routing from public landmark; test source failures and repeat imports.
3. Add gallery/routing contract and scoped ingestion with migration, verify existing decisions and authentication.
4. Generalize to karate and football; implement real category refresh with deduplication and cache.
5. Typecheck/build, mobile/iPad visual review, verify favorites and sheet keyboard behavior.
6. Preview approval then production cutover; archive old data and retire old jobs only after explicit review. No destructive cleanup during development.
Existing rules/EXPLORE_RESEARCH_RULES.md stays unchanged while legacy scheduler is active.
