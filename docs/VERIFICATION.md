# Verification record

Verified locally December 19, 2026, on Windows with Node.js 24, Next.js 16.5.3, and Google Chrome.

- `npm test`: 70 tests passed in eight files. Covers kit defaults and quantity caps, exact ammunition stacks, rarity and level-one weapon invariants, shield/attachment compatibility, weighted attachment boundaries and rarity distribution, novelty/Hullcracker exclusion, visual-wheel filtering, and custom presets.
- PostgreSQL tests execute both migrations, idempotent seeds, foreign keys, preset ownership isolation, parameterized CRUD, and persistent rate limits in PGlite. Cached policies preserve default flags, per-item quantity caps, and attachment rules. Old revisions fall back to the new bundled policy.
- `npm run typecheck` and `npm run build`: passed.
- `npm run test:e2e`: 11 browser tests passed against the production server. Confirms that all seven paid-item wheels start together and spin for exactly three seconds, default supplies and attachments have no wheels, the final result matches every visible winner, and keyboard/result focus works. Also covers reduced motion, all tier exports, responsive layouts, preset-only create/rename/edit/delete, blocked storage, and malformed legacy drafts.
- Desktop and 390px mobile screenshots of the simplified homepage and simultaneous wheel grid were reviewed. No horizontal overflow was detected.

The client account tests explicitly mock signed-in API responses; SQL ownership tests use the actual PostgreSQL statements. No live GitHub OAuth callback, external PostgreSQL deployment, or Vercel deployment was performed. Configure those services and run the README's hosted smoke checks before enabling production accounts.

Existing installations should run `npm run db:migrate` followed by `npm run db:seed` to persist the updated kit policies and pool metadata. Historical exact-loadout records are retained untouched, with no application route exposing them. Only reusable randomizer presets can be saved now.

The exact JFritz upload remains unverified, so the configurable video placeholder remains active. Public item data and compatibility can change with game patches; source and asset provenance are recorded in SOURCES.md.

## Hosted database setup follow-up

The reported generic migration error was reproduced with DATABASE_URL unset and no loaded environment file. A private .env.local template was prepared with TLS enabled and a blank connection string for the operator to fill in locally. The migration command now reports missing/invalid configuration and safe code-based connection errors; environment loading matches Next.js. Migration, seed, and sync cleanup no longer creates a second pool after a failure.

After these fixes, all 91 tests in 11 files and the production build passed. Added tests exercise actual migration reruns, rollback and retry, immutable migration checksums, URL validation, error redaction, and cleanup after failed connections. No hosted migration was run because the hosted connection string has not been configured.
