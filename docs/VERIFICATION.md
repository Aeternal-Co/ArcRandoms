# Verification record

Verified locally December 19, 2026, on Windows with Node.js 24, Next.js 16.5.3, and Google Chrome.

- `npm test`: 93 tests passed in 11 files. Covers kit defaults, per-item quantity ranges and caps, exact ammunition stacks, rarity and level-one weapon invariants, shield/attachment compatibility, weighted attachment boundaries and rarity distribution, novelty/Hullcracker exclusion, visual-wheel filtering, custom presets, and database command regressions.
- PostgreSQL tests execute both migrations, idempotent seeds, foreign keys, preset ownership isolation, parameterized CRUD, and persistent rate limits in PGlite. Cached policies preserve default flags, per-item quantity ranges and caps, and attachment rules. Old revisions fall back to the new bundled policy.
- `npm run typecheck` and `npm run build`: passed.
- `npm run test:e2e`: 11 browser tests passed against the production server. Confirms that all six paid-item wheels start 0.3 seconds apart and each spins for exactly three seconds. Ammo, default supplies and attachments have no wheels; matching ammo appears in the final equipment view. The final result matches every visible winner, and keyboard/result focus works. Also covers reduced motion, all tier exports, responsive layouts, preset-only create/rename/edit/delete, blocked storage, and malformed legacy drafts.
- Desktop and 390px mobile screenshots of the simplified homepage and wheel grid were previously reviewed. Current browser tests detected no horizontal overflow.
- Attachment display was checked in Chrome with primary and secondary weapons: local item images load, names and hardpoints remain visible, failed images use a labeled fallback, and empty weapons show no attachment tiles. Reviewed desktop and 390px mobile screenshots; mobile weapons with attachments use the full width above augment/shield slots.

The client account tests explicitly mock signed-in API responses; SQL ownership tests use the actual PostgreSQL statements. No live GitHub OAuth callback, external PostgreSQL deployment, or Vercel deployment was performed. Configure those services and run the README's hosted smoke checks before enabling production accounts.

Existing installations should run `npm run db:migrate` followed by `npm run db:seed` to persist the updated kit policies and pool metadata. Historical exact-loadout records are retained untouched, with no application route exposing them. Only reusable randomizer presets can be saved now.

Policy revision 4 gives 3–5 Light Impact Grenades or 2–4 Adrenaline Shots when those items are selected. Tests exercise every quantity in each range, preserve other supply limits, and verify capacity. The existing JSONB pool metadata supports these ranges without another schema migration. Cached revision 3 policies fall back to the current bundled rules until reseeded. Custom presets retain their own quantity settings.

Pink policy revision 5 adds exactly five Shield Rechargers as default supplies, without a visual wheel. The existing default-total, capacity and export checks include this quantity. Older cached pink definitions use the bundled revision until reseeded.

The exact JFritz upload remains unverified, so the configurable video placeholder remains active. Public item data and compatibility can change with game patches; source and asset provenance are recorded in SOURCES.md.

## Hosted database setup follow-up

The reported generic migration error was reproduced with DATABASE_URL unset and no loaded environment file. A private .env.local template was prepared with TLS enabled and a blank connection string for the operator to fill in locally. The migration command now reports missing/invalid configuration and safe code-based connection errors; environment loading matches Next.js. Migration, seed, and sync cleanup no longer creates a second pool after a failure.

After these fixes, all 91 tests in 11 files and the production build passed. Added tests exercise actual migration reruns, rollback and retry, immutable migration checksums, URL validation, error redaction, and cleanup after failed connections. No hosted migration was run because the hosted connection string has not been configured.
