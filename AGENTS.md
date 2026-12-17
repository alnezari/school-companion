# Engineering instructions

Keep one Next.js app. The launcher, login, authentication, motion and AdminMode are shared. Keep school, books and Quest independent. Each owns its data and user flows. Preserve the visual design, English and Arabic text, reduced motion and tablet behavior.

* Read README.md before changing a data contract. Add a focused regression test. Run npm ci, npm run check, npm audit and the browser suite before shipping. Test database policies with both family and unrelated identities.
* Never commit private data, signed URLs, service credentials, family identifiers or live fixtures. This repository is public. RLS is mandatory, including on new tables. Keep service access under server routes. Never trust the admin cookie for authorization.
* The admin switch is a child-proof preference. Reuse AdminLock and useAdmin. Never create another dashboard or per-module unlock state. Guard both direct access and relocking for Quest.
* Keep deployed migrations append-only. Check pg_catalog, grants, storage and actual dependencies before changes. Checkpoint before removing data. Apply additive changes before application rollout and destructive changes after validation.
* For releases affecting import semantics, sources, validation, categories or database compatibility, update the versioned contract in rules/myschool-v2.md. Bind private placeholders from the current saved task, synchronize the resulting exact text to the existing MySchool 2.0 Import automation, preserve its schedule, then read back and compare. Preserve the previous version in Git. Never ship an incompatible change without verified synchronization.
* Routine presentation changes do not require scheduler changes. Weekly runs must use only Drive and Supabase. Never add GitHub, deployment access or a second importer to their runtime.
