# Engineering instructions

Keep one Next.js app. The launcher, login, authentication, motion and AdminMode are shared. Keep school, books and Quest independent. Each owns its data and user flows. Preserve the visual design, English and Arabic text, reduced motion and tablet behavior.

## UI UX Pro Max

* For every task, check whether users will see or feel a change, including navigation, feedback, loading, errors and motion. Skip the lookup if there is no user-facing impact.
* Before implementing a user-facing change, inspect the existing flow and run a focused lookup from the repo root, e.g. `python3 tools/ux.py ux "touch target spacing"`. Use generic terms only. The helper uses Python 3.12+ and npm's cache or registry. If unavailable, report the gap and review the same issue manually.
* Treat results as advice. Preserve approved patterns and reuse shared components. A suggestion never authorizes a redesign, dependency or external asset. Check the affected flow with synthetic data on touch screens, in English and Arabic (RTL) and with reduced motion. In the PR, briefly explain which advice you used or declined and why.

## Definition of done

* Read README.md and the affected module before editing. Reproduce each defect with a synthetic regression test. Check intermediate frames, delayed or failed requests and a second session when relevant. Preserve optimistic feedback and confirmed persistence.
* Use Node from .nvmrc. Install with `npm ci --ignore-scripts`. Use `npm run quick` during edits, `npm run verify` before release and `PROFILE=45 npm run verify` for five samples per navigation profile. Never skip missing tests. Review changed route and deferred byte counts. Changing a budget requires before and after evidence.
* For each dependency, external call, permission, database object or job, establish its owner, purpose, failure path and how to remove it. Keep data loads scoped to user intent, short lived, isolated by session and invalidated on mutation. No background catalog or module reads on Home.
* On a short branch compare the deployed SHA and database with source. Verify the exact candidate tree and preview before advancing main. Confirm the resulting production alias and SHA, denied routes, affected journeys and recovery point. Report any unavailable checks explicitly. Do not disable verification to make a build pass.

## Boundaries
* Never commit private data, signed URLs, service credentials, family identifiers or live fixtures. This repository is public. RLS is mandatory, including on new tables. Keep service access under server routes. Never trust the admin cookie for authorization.
* The admin switch is a child-proof preference. Reuse AdminLock and useAdmin. Never create another dashboard or per-module unlock state. Guard both direct access and relocking for Quest.
* Keep deployed migrations append-only. Check pg_catalog, grants, storage and actual dependencies before changes. Checkpoint before removing data. Apply additive changes before application rollout and destructive changes after validation.
* For releases affecting import semantics, sources, validation, categories or database compatibility, update the versioned contract in rules/myschool-v2.md. Bind private placeholders from the current saved task, synchronize the resulting exact text to the existing MySchool 2.0 Import automation, preserve its schedule, then read back and compare. Preserve the previous version in Git. Never ship an incompatible change without verified synchronization.
* Routine presentation changes do not require scheduler changes. Weekly runs must use only Drive and Supabase. Never add GitHub, deployment access or a second importer to their runtime.
