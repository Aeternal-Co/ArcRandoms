# Arc Randoms

A free, unofficial ARC Raiders paid-kit and custom randomizer application built with Next.js, React, TypeScript, PostgreSQL, and NextAuth. Guests can configure, randomize, and export results. GitHub sign-in adds private reusable randomizer presets. Exact loadout building and account saves have been removed. Players equip generated kits manually.

## Local setup

Requires Node.js 22.12+ (Node 24 LTS recommended), npm, and PostgreSQL 16+ for account features. The committed lockfile is the dependency source of truth. On Windows use `npm.cmd` if PowerShell blocks `npm.ps1`.

```sh
npm ci
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000. Guests work immediately, including without environment variables or PostgreSQL. The UI clearly identifies the bundled catalog and unavailable account configuration. Browser storage holds the current guest randomizer draft when available; it is not an account backup. JSON export works for guests and signed-in users.

For a local database, Docker Compose is provided:

```sh
docker compose up -d db
npm run db:migrate
npm run db:seed
```

The example connection URL matches this development-only database. The migration command applies ordered SQL files in transactions under an advisory lock and records checksums. The seed is transactional and idempotent, inserts no users, and supplies 156 catalog items, upgrade variants, compatibility rules, and configurable tier policies. It replaces reviewed catalog/kit seed values; back up deliberate operator changes before reseeding. Scripts load `.env.local` and `.env` without overriding deployment variables.

For hosted PostgreSQL, use the connection string from your database provider in the private `.env.local` file:

```dotenv
DATABASE_URL="postgresql://USER:PASSWORD@HOST:5432/DATABASE"
DATABASE_SSL=true
```

Replace the example with your provider's actual connection string; keep it out of chat and Git. Environment files live in the project root, beside `package.json`. Scripts use Next.js environment-file precedence and variable expansion, including environment-specific files. Percent-encode reserved characters in connection URL credentials; a literal dollar sign in an environment-file value must be escaped as `\$` if it is not already URL-encoded. Hosted certificates are verified; provide `DATABASE_CA_CERT` for a provider-specific private CA.

Then run `npm run db:migrate` and `npm run db:seed`. If a hosted transaction pooler rejects migration locks or schema operations, use the provider's direct/session connection URL for those commands. Guest kit and custom randomizers do not require a database.

`.env.example` is a template and is not loaded. A `DATABASE_URL is missing` error means no nonempty connection string was found in the loaded environment. The migration command now distinguishes missing/invalid configuration, authentication, DNS/network, TLS, permissions, and changed migration files without printing credentials or raw driver errors. Connection failures also close the database pool before exiting.

## Authentication

Create a [GitHub OAuth app](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/creating-an-oauth-app) with a local callback of `http://localhost:3000/api/auth/callback/github`. Add `GITHUB_ID`, `GITHUB_SECRET`, `NEXTAUTH_URL=http://localhost:3000`, and a random `NEXTAUTH_SECRET` of at least 32 characters to `.env.local`:

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

The account feature requires a migrated database and all OAuth settings. No passwords are collected. GitHub is used solely for this app's identity; never supply Embark credentials or player authentication tokens. OAuth uses state and PKCE, encrypted seven-day JWT sessions, and production Secure/HttpOnly/SameSite cookies. Sign-out clears the current browser session. Deleted users immediately lose access. See [backend details](docs/backend.md) for session revocation limits and operational security.

Every account-data read, update, and deletion uses server-derived user identity and ownership-scoped SQL. Writes require same-origin requests, validated JSON, bounded bodies, parameterized queries, per-account quotas, and a shared PostgreSQL rate limiter. Account responses are private and uncached. Secrets never use a `NEXT_PUBLIC_` prefix.

## App behavior

- `/`: concise welcome, green/blue/pink kit cards, Custom Randomizers, JFritz acknowledgement, and optional verified video embed.
- `/kits/green`, `/kits/blue`, `/kits/pink`: generate the complete result first. Item wheels start **0.3 seconds apart** and each spins for **three seconds**, passing 48 cards before landing. A brief 500 ms hold after the last winner precedes the equipment view. Ammo, attachments and default medical supplies appear in the completed kit without visual wheels. Skip reveal and reduced motion remain supported.
- `/custom`: configure eligible pools, fixed items, upgrade levels, attachments, quantity ranges, and optional slots (50% inclusion). Generated results share the equipment view and staggered animation; ammo and attachments have no wheels. Experimental combinations show warnings. There is no exact-loadout builder or account save for generated results.
- `/my-randomizers`: save, rename, edit, copy, and delete reusable randomizer presets. Legacy `/loadouts` links redirect here; historical exact-loadout records are retained without an application API.
- `/signin`: GitHub sign-in, with guest access when account services are unconfigured.

| Kit   | Default medical supplies (no wheels)                 | Additional medical / utility / grenade                 | Ammo     |
| ----- | ---------------------------------------------------- | ------------------------------------------------------ | -------- |
| Green | 3 Bandages, 2 Shield Rechargers                      | One separate selection per category, quantity 1 each   | 1 stack  |
| Blue  | 2 Herbal Bandages, 3 Bandages, 4 Shield Rechargers   | One separate selection per category, quantity 1–2 each | 2 stacks |
| Pink  | 3–5 Herbal Bandages, 5 Bandages, 5 Shield Rechargers | One separate selection per category, quantity 1–3 each | 3 stacks |

Light Impact Grenades give 3–5 and stims (Adrenaline Shots) give 2–4 when selected in paid kits, overriding the category's usual quantity. Their current pools are in the green kit. Custom presets retain their own configured quantity ranges. Vita Shot is capped at one whenever selected. Every paid kit has exactly one level-one weapon and same-tier augment, plus a compatible shield. Pink shields are medium or compatible heavy. Hullcracker, novelty food/drinks, musical instruments, cameras, and similar novelty equipment are excluded from random selection. The curated medical pools use ordinary bandages, shield recovery, Vita items, and defibrillators.

Weapon attachments are generated silently per verified hardpoint. Maximum rarity is common (grey) for green kits, uncommon (green) for blue kits, and rare (blue) for pink kits. Each hardpoint first has a 65% attachment-selection chance, followed by rarity weights: none 40, common 50, uncommon 15, rare 1 (eligible tiers only). Rarity is selected before an item, so adding more blue choices never increases their probability. With all groups eligible, blue is approximately 0.61% per hardpoint. Duplicate hardpoints and incompatible modifications are excluded. Settings are configurable in the kit definitions.

Equipped attachments appear inside each weapon panel with their item pictures, names, hardpoints, and rarity colors. This includes secondary weapons in custom results. Missing images use the existing labeled fallback.

Sound is optional and initially muted. Keyboard navigation, result focus, reveal skipping, reduced motion, and responsive layouts are supported. Fonts and seeded item art are local. YouTube loads only after pressing play through its privacy-enhanced embed host.

## Catalog, sources, and configurable policies

`src/lib/seed-items.json` is the reviewed development snapshot. `src/lib/catalog.ts` defines default tier pools/quantity bounds. PostgreSQL `kit_definitions` and ordered `kit_pools` can override matching policy revisions without rebuilding. Migration 002 adds per-pool metadata for quantity caps, item-specific `quantityRanges` and default supplies. Run `npm run db:migrate` and `npm run db:seed` when upgrading an existing installation. Older cached policy revisions automatically use the current bundled rules until reseeded. **Ammo bounds in paid definitions count full ammunition stacks; all other bounds count individual items.** A preset's quantity bounds always count individual items. The engine converts totals to physical stacks using each item's stack limit.

The documented public [MetaForge API](https://metaforge.app/arc-raiders/api) is the only optional upstream data integration. Its [usage rules](https://metaforge.app/api-access) require attribution, local caching, a named User-Agent, and respect for rate limits; commercial use requires the appropriate permission/tier. The app displays a visible MetaForge link and never fetches upstream on a page view.

```sh
npm run catalog:sync
```

This explicit operator command validates/paginates the public item response below the free request limit, honors `Retry-After`, caches raw records in PostgreSQL, and refreshes existing reviewed items atomically. Unknown items remain in the raw cache until their rules are reviewed. It preserves curated ammunition, augment capacity, shield compatibility, attachment compatibility, and kit policy. A failed sync leaves the previous catalog intact. Keep those rules reviewed after game patches. There is no automatic schedule or private/game API integration.

The snapshot includes standard base weapons across all rarities, standard augments, all 38 normal modifications, ammunition, shields, and normal Quick Use items with finite usable metadata. Amplified challenge variants and integrated abilities are excluded; these are documented rather than silently treated as ordinary items. Upstream is community-maintained, not official Embark statistics. Local art URLs, upstream identifiers, and timestamps are recorded in [the asset manifest](public/items/manifest.json) and [source notes](docs/SOURCES.md).

## Assumptions and known limits

- “Pink” maps to Epic, green to Uncommon, and blue to Rare. “Paid” refers to acquiring equipment with in-game resources; the site has no payments or fees.
- The model provides two equipped weapon positions, one augment, and one shield. Carried extras use backpack stacks. Every supply is conservatively assigned to backpack capacity; quick-use, safe-pocket, and specialty slots do not increase the capacity budget. Weight includes equipped equipment and attachments. Missing augment uses a 14-slot/35 kg development fallback and warns.
- Quantities can span stacks; the equipment view splits them into physical stacks. Very large experimental builds render the first 60 filled stacks with an explicit remainder; calculations and JSON export retain every item. Saved presets support 64 randomizer slots, 999 units per slot, and 64 experimental fixed attachments per weapon.
- Values use public catalog sell values. Upgrade values are an **estimate of +35% of base value per level**, not verified upgrade prices or live market quotations. The UI labels totals as estimates.
- Verified attachment compatibility is available only for a curated subset. Other modifications show an explicit “unverified” warning. Inference about hardpoint conflicts is also documented; check the game before equipping. Only reusable randomizer rules are saved; generated exact results can be exported.
- Atomic generation searches compatible combinations with bounded attempts, reduces supply quantities only to configured minima when necessary, and returns a readable error if no complete kit fits. It never silently drops required categories or returns a partial kit.
- The exact official JFritz upload **could not be verified**. The homepage uses the requested configurable placeholder. After verifying the uploader and title, set `NEXT_PUBLIC_JFRITZ_VIDEO_ID` to its 11-character YouTube ID and rebuild. No guessed video is embedded.
- ARC Raiders names, official wordmark, and item renderings belong to their respective owners. Original Arc Randoms branding, landscape, card treatment, and equipment interface do not copy the game's UI. Source provenance is documented; no blanket asset redistribution license is claimed.

## Verification

```sh
npm test
npm run typecheck
npm run build
npm run test:e2e
```

Unit/property tests cover paid rarity, exactly one level-one weapon, compatibility, matching ammo, stacks/capacity/weight, empty or impossible pools, and custom randomization. PGlite runs the actual PostgreSQL migration, idempotent seed, foreign keys, owner-scoped CRUD, SQL parameterization, cascade deletion, quotas, and mutation throttling. It is PostgreSQL compiled to WebAssembly, not a mocked SQL parser.

Playwright uses installed Google Chrome (`channel: chrome`); install Chrome or run `npx playwright install chrome` on your test host. It starts the **production** server after `npm run build` (or reuses an existing one locally). Browser tests cover responsive layouts, guest flows, staggered three-second reveals, non-animated ammo, default supplies and attachments, reduced motion, presets, export, and client saved-record CRUD using explicitly mocked signed-in API responses. They do not assert that real GitHub credentials or a hosted PostgreSQL deployment have been exercised. Reports are written to ignored `playwright-report/` and `test-results/` directories.

## Deploy to Vercel

1. Put this source and lockfile in a Git repository and import it into Vercel. Use the Next.js framework preset, Node 24, install command `npm ci`, and build command `npm run build`. No static export or custom adapter is needed. See [Vercel's Next.js deployment guidance](https://vercel.com/kb/guide/nextjs-on-vercel-vs-netlify).
2. Provision a PostgreSQL database and add a pooled `DATABASE_URL` to the project's Production environment. Use a provider whose certificate validates against the platform trust store; provide `DATABASE_CA_CERT` for a private CA. Production connections always verify TLS. Do not disable certificate verification.
3. From a trusted terminal with the target database environment, run `npm run db:migrate` and `npm run db:seed` once before enabling account use. Migrations are deliberately separate from builds to avoid surprise production schema changes. Back up the database before future migrations/reseeds.
4. Register a production GitHub OAuth app for the final domain, callback `https://your-domain/api/auth/callback/github`. Set `GITHUB_ID`, `GITHUB_SECRET`, a fresh `NEXTAUTH_SECRET`, and `NEXTAUTH_URL=https://your-domain`. Configure preview deployments with separate credentials/database or leave account settings absent. Do not share production data with untrusted previews.
5. Optionally set the verified JFritz video ID and MetaForge contact URL. Vercel [environment changes apply to new deployments](https://vercel.com/docs/environment-variables); redeploy after changing them. Public video configuration is baked into the client build.
6. Deploy, then smoke-test the real sign-in callback, two separate accounts, save/edit/rename/delete, all paid tiers, guest randomization, and catalog fallbacks. Check server logs without adding credential/session logging. Use `npm run catalog:sync` explicitly when reviewing a data update.

This repository is prepared for Vercel, but **no Vercel deployment, external database provisioning, or live OAuth callback is claimed completed**. The local app and tests run without those external services; persistent account features require them.

## Structure

```text
src/app/                 Pages and server route handlers
src/components/          Responsive UI, equipment, staggered wheels, preset editor and library
src/lib/engine.ts        Pure reusable randomization and analysis
src/lib/catalog.ts       Configurable default kit policies
src/lib/validation.ts    Shared payload schemas and reference validation
src/lib/server/          Auth, PostgreSQL, ownership, cache and sync helpers
db/migrations/           Versioned SQL with foreign keys and indexes
scripts/                 Migration, seed, public data sync and asset provenance
public/                  Local item art, official wordmark and licensed fonts
tests/                   Engine and PostgreSQL/security tests
e2e/                     Production browser workflows
```
