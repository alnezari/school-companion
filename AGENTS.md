# Repository development instructions

## MySchool 2.0 production release safeguard

At the production release boundary only, assess whether the change affects MySchool 2.0 import semantics, categories, validation, source interpretation, database schema or imported-data/frontend compatibility. Routine visual, navigation, motion, and other changes that do not affect the import contract proceed normally; no scheduler calls or new approvals are required.

For import-affecting releases, update the canonical versioned scheduler runtime contract in `rules/myschool-v2.md`, copy that exact contract into the existing ChatGPT automation **MySchool 2.0 Import** (preserving its schedule and data isolation), and read back its saved instructions/version to verify the synchronization. Coordinate incompatible schema changes safely with the scheduler before declaring production release complete. If required synchronization cannot be verified, do not ship incompatible changes; unrelated releases need not wait. Keep the old working contract available for rollback.

Weekly imports are self-contained using Google Drive and Supabase; they must not read GitHub, require GitHub authorization, push commits or deploy the app. GitHub is the development-time source of truth, not a runtime dependency. Do not create background synchronization, extra infrastructure, or a separate rules database table. Do not modify legacy school or other modules as part of this safeguard.
