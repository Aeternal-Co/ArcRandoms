# Arc Randoms

A free, unofficial ARC Raiders paid-kit and custom randomizer application built with Next.js, React, TypeScript, PostgreSQL, and Neon Auth. Guests can configure, randomize, and export results. Email/password or Google sign-in adds private reusable randomizer presets. Legacy GitHub authentication remains available as an alternative configuration. Exact loadout building and account saves have been removed. Players equip generated kits manually.

## Local setup

Requires Node.js 22.12+ (Node 24 LTS recommended), npm, and PostgreSQL 16+ for account features. The committed lockfile is the dependency source of truth. On Windows use `npm.cmd` if PowerShell blocks `npm.ps1`.

```sh
npm ci
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000. Guests work immediately, including without environment variables or PostgreSQL. The UI clearly identifies the bundled catalog and unavailable account configuration. Browser storage holds the current guest randomizer draft when available; it is not an account backup. Generated-result JSON export works for guests and signed-in users.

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

Then run `npm run db:migrate` and `npm run db:seed`. Use the provider's direct/session connection URL for migrations, which use a session advisory lock. Use a pooled URL for application traffic on Vercel. Guest kit and custom randomizers do not require a database.

`.env.example` is a template and is not loaded. A `DATABASE_URL is missing` error means no nonempty connection string was found in the loaded environment. The migration command now distinguishes missing/invalid configuration, authentication, DNS/network, TLS, permissions, and changed migration files without printing credentials or raw driver errors. Connection failures also close the database pool before exiting.

## Authentication

The recommended setup uses [Neon Managed Better Auth](https://neon.com/docs/auth/quick-start/nextjs-api-only) through the pinned official `@neon/auth` SDK. Enable Auth in the same Neon project/branch as your app database, enable email/password and email verification, and add these private settings:

```dotenv
NEXTAUTH_URL=http://localhost:3000
NEON_AUTH_BASE_URL=https://YOUR_AUTH_ENDPOINT/neondb/auth
NEON_AUTH_COOKIE_SECRET=YOUR_DISTINCT_RANDOM_SECRET
NEON_AUTH_GOOGLE_ENABLED=false
```

Copy the actual Auth URL from Neon; it is separate from `DATABASE_URL`. Generate a cookie secret of at least 32 characters once:

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

Run `npm run db:migrate` to apply migration 003, then restart the app. `/signup`, `/signin`, `/verify-email`, `/forgot-password`, and `/reset-password` provide the account flows. Neon stores and hashes account passwords; the application's users table stores provider identities and profile fields. App signup/reset requests require 12–128 character passwords. No game credentials are requested.

To enable Google, configure the provider in Neon and set `NEON_AUTH_GOOGLE_ENABLED=true`. The provider callback is `{NEON_AUTH_BASE_URL}/callback/google`; the application's return route is `/auth/callback`. Before production, use your own Google OAuth credentials and add the final HTTPS app origin to Neon's trusted domains. Configure and test email delivery for verification and reset links. Follow [the complete authentication setup](docs/AUTH.md) for dashboard steps, environment settings, deployment, and live checks.

For the existing GitHub-only alternative, leave all `NEON_AUTH_*` settings empty, set `GITHUB_ID`, `GITHUB_SECRET`, a 32+ character `NEXTAUTH_SECRET`, and `NEXTAUTH_URL`, and register `http://localhost:3000/api/auth/callback/github` as the local GitHub callback. Existing GitHub users/presets survive migration 003. Neon and legacy GitHub identities are never merged by email; see [backend details](docs/backend.md) before changing a populated installation's auth mode.

Every account-data read, update, and deletion uses server-derived user identity and ownership-scoped SQL. Writes require same-origin requests, validated JSON, bounded bodies, parameterized queries, per-account quotas, and a shared PostgreSQL rate limiter. Account responses are private and uncached. Secrets never use a `NEXT_PUBLIC_` prefix.

## App behavior

The homepage now includes a $5-default, custom-amount Stripe tip section and a protected contact card for Ryan Kane. Stripe and Cloudflare Turnstile setup, validation behavior and activation limits are in [SUPPORT.md](docs/SUPPORT.md). Both features remain visibly unavailable until their required keys are configured. Every rolling page always plays five-second spins with a half-second stagger, including when the device requests reduced motion. The manual Skip reveal button remains available.

Attachment mounting uses reviewed weapon-side hardpoints as well as the mod's compatibility list. Tempest cannot roll stocks and Venator cannot roll muzzle mods. Paid kits, True Randomizer and custom presets share the restriction; custom selections apply only where compatible, with one mod per hardpoint. See [ATTACHMENTS.md](docs/ATTACHMENTS.md). Existing databases can refresh mounting metadata and rules without replacing catalog prices, kit policies or accounts using `npm run db:seed:attachments`.

- `/`: concise welcome, Uncommon/Rare/Epic kit cards with Coins price tags, True Randomizer, Custom Randomizers, and the verified JFritts Games video.
- `/kits/green`, `/kits/blue`, `/kits/pink`: generate the complete result first. Item wheels start **0.5 seconds apart** and each spins for **five seconds**, passing 48 cards before landing. A brief 500 ms hold after the last winner precedes the equipment view. Ammo, attachments and default medical supplies appear in the completed kit without visual wheels. Skip reveal and reduced motion remain supported.
- `/true-randomizer`: all supported weapon rarities and legal weapon levels 1–4, random compatible attachments through legendary, and compatible augment/shield. A second weapon has a 50% chance per complete roll, decided once before capacity retries. Each weapon has its own level, attachments and visible wheel; there are eight or nine visible rolls including augment, shield, one medical, two grenade, and two utility. Defaults are 1–5 Herbal Bandages, 3–5 Bandages, and 3–5 Shield Rechargers. Two matching ammo stacks are supplied per weapon; shared ammo types combine their quantities. The second weapon uses a different eligible weapon when available. Extra supplies use full normal catalog pools across rarities, including Wolfpack here; novelty items and Hullcracker remain excluded. Supply quantities are 1–3, except Light Impact Grenades 3–5, stims 2–4, and Vita Shot/singletons one total each. Configuration is in `src/lib/true-randomizer.ts`. Complete-kit capacity checks apply without dropping the second weapon on a selected two-weapon roll.
- `/custom`: configure eligible pools, fixed items, upgrade levels, attachments, quantity ranges, and optional slots (50% inclusion). Create randomizer validates the rules and opens the separate rolling page. Signed-in users can save rules here. There is no exact-loadout builder or account save for generated results.
- `/custom/roll`: automatically roll the created rules in a full-width view, without the editor beside it. Results use the equipment interface and staggered animation; ammo and attachments have no wheels. Reroll generates another complete result, and Edit randomizer returns to the current rules. Experimental combinations show warnings. Guest rules transfer in memory even if browser storage is blocked; a stored draft also supports refresh. A direct visit without a draft offers a setup link.
- `/my-randomizers`: save, rename, edit, copy, and delete reusable randomizer presets. Roll randomizer opens `/custom/roll?id=<uuid>` using only the signed-in account's records; Edit opens setup separately. Legacy `/loadouts` links redirect here; historical exact-loadout records are retained without an application API.
- `/signup`, `/signin`: Neon email/password accounts and optional Google sign-in, or the configured legacy GitHub alternative. Guests remain welcome.
- `/verify-email`, `/forgot-password`, `/reset-password`: email verification codes and password recovery. Verification links return through `/auth/callback`.

Paid-kit pages and True Randomizer start automatically when opened, including through the homepage and tier switcher. There is no separate initial roll button. The page briefly shows loading when its item pools are still arriving; catalog failure uses the bundled fallback. A completed result offers a whole-kit reroll, and generation errors offer Try again. Homepage selections unlock optional sound during the navigation gesture. Direct page loads roll without forcing browser-blocked audio; reroll or sound controls can enable it. Prefetching and unrelated account/catalog updates do not create extra rolls.

| Kit      | Default medical supplies (no wheels)                 | Additional medical / utility / grenade                 | Ammo     |
| -------- | ---------------------------------------------------- | ------------------------------------------------------ | -------- |
| Uncommon | 3 Bandages, 2 Shield Rechargers                      | One separate selection per category, quantity 1 each   | 1 stack  |
| Rare     | 2 Herbal Bandages, 3 Bandages, 4 Shield Rechargers   | One separate selection per category, quantity 1–2 each | 2 stacks |
| Epic     | 3–5 Herbal Bandages, 5 Bandages, 5 Shield Rechargers | One separate selection per category, quantity 1–3 each | 3 stacks |

The displayed kit names/prices are **Uncommon: 20,000 Coins**, **Rare: 35,000 Coins**, and **Epic: 50,000 Coins**, configured together in `src/lib/kit-presentation.ts`. These are the operator-requested kit prices, separate from the generated equipment's estimated sell value. Internal green/blue/pink identifiers preserve existing routes, rarity rules and presets. The app displays no payment or purchase flow. Both kit prices and estimated equipment values use the game's Coins icon, cached locally with provenance in [SOURCES.md](docs/SOURCES.md).

Light Impact Grenades give 3–5 and stims (Adrenaline Shots) give 2–4 when selected, overriding the category's usual quantity. Custom presets retain their own configured ranges. Vita Shot is capped at one total across paid supply slots. Every paid kit has exactly one level-one weapon and one augment matching its rarity: Uncommon uses green, Rare blue, and Epic pink. Epic includes light-only pink augments and supplies a light shield only when one is selected; every other Epic augment receives a compatible medium or heavy shield. Higher kits retain lower supply choices. Supplies lose 15% relative weight for each rarity step below the kit (`0.85 ** distance`); Epic doubles the resulting weight for blue grenades and gadgets, including mines and bonus random-supply slots. Blue medical items receive no extra boost. Snap Hook remains a nominal 1% per eligible roll. These are per-item weights; actual outcomes also depend on compatibility and capacity. Hullcracker, Emperor Beacon and novelty food/drinks, instruments, cameras and toys remain excluded.

Rare has one bonus random-supply roll, and Epic has two, mixing usable medical items, grenades, mines and utilities across all rarities. They use quantities 1–2 and 1–3 respectively, with the special ranges and caps above. Automatic white bandages and Shield Rechargers stay outside these pools. Each bonus has its own wheel. Migration 004 enables these mixed categories in PostgreSQL; pool labels and weights round-trip through JSONB metadata. Epic's grenade roll now includes every eligible grenade, mine and trap except its previously excluded Wolfpack.

Rascal is excluded from the blue paid-kit weapon pool.

All kit utility pools include barricades, door blockers, smoke, stims, Crash Mats, Noisemakers, and suitable mines. Uncommon can roll Gas/Pulse Mines; Rare adds Explosive/Jolt Mines and Zipline; Epic adds Deadline and Snap Hook. Mines occupy the utility roll without changing their catalog category or existing custom preset slots. Configurable `itemWeights` apply to equipment and supplies; omitted entries weigh one, and zero excludes an item.

Epic's extra healing pool includes Herbal Bandages, Sterilized Bandages, Vita Shot, Vita Spray, Defibrillator, and Surge Shield Recharger. Rolled herbals add to defaults, including when selected in bonus slots. Default white bandages and Shield Rechargers stay outside the wheels. Wolfpack is excluded from Epic paid kits, including overridden/cached pools, and remains available to True/Custom Randomizers. Pink supplies with a catalog stack limit of one are capped at one total per item, including Deadline, Vita Spray and Snap Hook. The shared cap prevents duplicates across ordinary and bonus pools; bonus singleton supplies are also capped at one in Rare. Custom presets retain their configured ranges.

Weapon attachments are generated silently per verified hardpoint. Maximum rarity is common (grey) for green kits, uncommon (green) for blue kits, and rare (blue) for pink kits. Each hardpoint first has a 65% attachment-selection chance, followed by rarity weights: none 40, common 50, uncommon 15, rare 1 (eligible tiers only). Rarity is selected before an item, so adding more blue choices never increases their probability. With all groups eligible, blue is approximately 0.61% per hardpoint. Duplicate hardpoints and incompatible modifications are excluded. Settings are configurable in the kit definitions.

Equipped attachments appear inside each weapon panel with their item pictures, names, hardpoints, and rarity colors. This includes secondary weapons in custom results. Missing images use the existing labeled fallback.

Sound starts enabled and begins after a roll or sound-toggle interaction, following browser autoplay rules. The header mute button remembers the player's choice. Original synthesized industrial sounds add mechanical spin ticks, rarity-based landing tones and final item-discovery chimes. Completed equipment always uses staggered scanning lines, corner brackets and full discovery chimes, including on reduced-motion devices. Direct visits and refreshes require a user interaction before sound can start. Existing suspended audio contexts are resumed when playback is requested, where the browser permits it. Skipping a reveal cancels its spin audio, hidden tabs stop scheduled audio, and browsers without Web Audio can still generate kits. Keyboard navigation, result focus, reveal skipping and responsive layouts are supported. Fonts and seeded item art are local. YouTube loads only after pressing play through its privacy-enhanced embed host.

## Catalog, sources, and configurable policies

`src/lib/seed-items.json` is the reviewed development snapshot. `src/lib/catalog.ts` defines default tier pools/quantity bounds. PostgreSQL `kit_definitions` and ordered `kit_pools` can override matching policy revisions without rebuilding. Migration 002 adds per-pool metadata for quantity caps, item-specific `quantityRanges`, `itemWeights` and default supplies. Run `npm run db:migrate` and `npm run db:seed` when upgrading an existing installation. Older cached policy revisions automatically use the current bundled rules until reseeded. **Ammo bounds in paid definitions count full ammunition stacks; all other bounds count individual items.** A preset's quantity bounds always count individual items. The engine converts totals to physical stacks using each item's stack limit.

For a kit-policy-only update on an already seeded database, run `npm run db:migrate`, then `npm run db:seed:kits`. This transaction replaces the three kit definitions and their pools while preserving cached item edits and all account data. Migration 004 adds the mixed random category; existing data remains intact.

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
- The operator-configured JFritts Games upload was verified through YouTube metadata as “This Will END the FREE KIT Epidemic!” (`HHL75bBPtGc`). It is the default when `NEXT_PUBLIC_JFRITZ_VIDEO_ID` is unset. The setting accepts a bare ID or official HTTPS YouTube URL; malformed explicit values show an unavailable state. The original requested title was not established as a prior title. The privacy-enhanced player loads on click and supplies an official watch link. See [source notes](docs/SOURCES.md).
- ARC Raiders names, official wordmark, and item renderings belong to their respective owners. Original Arc Randoms branding, landscape, card treatment, and equipment interface do not copy the game's UI. Source provenance is documented; no blanket asset redistribution license is claimed.

## Verification

```sh
npm test
npm run typecheck
npm run build
npm run test:e2e
```

Unit/property tests cover paid rarity, exactly one level-one weapon, compatibility, matching ammo, stacks/capacity/weight, empty or impossible pools, and custom randomization. PGlite runs the actual PostgreSQL migration, idempotent seed, foreign keys, owner-scoped CRUD, SQL parameterization, cascade deletion, quotas, and mutation throttling. It is PostgreSQL compiled to WebAssembly, not a mocked SQL parser.

Playwright uses installed Google Chrome (`channel: chrome`); install Chrome or run `npx playwright install chrome` on your test host. It starts a fresh **production** server after `npm run build` on port 3100 (`PLAYWRIGHT_PORT` can override it), avoiding stale development servers. Browser tests cover responsive layouts, guest flows, staggered five-second reveals, non-animated ammo, default supplies and attachments, reduced motion, presets, export, signup, verification, login/logout, Google redirect wiring, and password recovery. Authentication browser tests explicitly mock provider/account API responses while using the real frontend SDK. SQL isolation and migration tests use actual PostgreSQL statements in PGlite. Live email delivery and Google/GitHub callbacks require the separately configured services. Reports are written to ignored `playwright-report/` and `test-results/` directories.

## Deploy to Vercel

1. Put this source and lockfile in a Git repository and import it into Vercel. Use the Next.js framework preset, Node 24, install command `npm ci`, and build command `npm run build`. No static export or custom adapter is needed. See [Vercel's Next.js deployment guidance](https://vercel.com/kb/guide/nextjs-on-vercel-vs-netlify).
2. Provision a PostgreSQL database and add a pooled `DATABASE_URL` to the project's Production environment. Use a provider whose certificate validates against the platform trust store; provide `DATABASE_CA_CERT` for a private CA. Production connections always verify TLS. Do not disable certificate verification.
3. From a trusted terminal with the target database environment, run `npm run db:migrate` and `npm run db:seed` once before enabling account use. Migrations are deliberately separate from builds to avoid surprise production schema changes. Back up the database before future migrations/reseeds.
4. Follow [Neon Auth setup](docs/AUTH.md). Set `NEXTAUTH_URL=https://your-domain`, `NEON_AUTH_BASE_URL`, `NEON_AUTH_COOKIE_SECRET`, and the Google flag in Vercel. Register your app origin in Neon and your Neon callback with Google. The legacy GitHub-only configuration is also documented. Use separate auth/database branches for previews; do not share production data with untrusted previews.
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
