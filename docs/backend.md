# Account storage and catalog operations

Guest randomization execute in the browser and require no database, OAuth provider, or game account. `/api/catalog` reads PostgreSQL only and falls back to the bundled reviewed seed when no cache is available. The `source`, `updatedAt`, and `stale` fields identify that state.

Sign-in uses the maintained NextAuth GitHub OAuth provider, its state/PKCE checks and CSRF protection, encrypted JWT sessions, production Secure cookies, HttpOnly cookies, and SameSite=Lax defaults. The only account identifier stored is GitHub's provider account ID. The app never accepts Embark credentials. A deleted database user immediately loses saved-data access. Sessions expire after seven days; signing out clears the browser session. An already copied stateless session is valid until expiry unless the user row is removed or the deployment secret is rotated.

PKCE is explicitly enabled alongside state; GitHub documents its S256 support in [Authorizing OAuth apps](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps). Production PostgreSQL connections always require TLS with certificate verification. `DATABASE_SSL=false` applies only outside production; supply `DATABASE_CA_CERT` for a private CA. SSL flags embedded in the connection string cannot weaken those settings.

`GET /api/account` returns `{ configured, user }`. Sign-in is configured only when `DATABASE_URL`, a `NEXTAUTH_SECRET` of at least 32 characters, `NEXTAUTH_URL`, `GITHUB_ID`, and `GITHUB_SECRET` are set. Configure the GitHub OAuth application's callback URL as `https://your-domain/api/auth/callback/github`. Use separate OAuth apps for local and production domains. Do not use a Vercel preview hostname with a production callback unless explicitly configured as the canonical origin.

Saved-data endpoints are Node.js route handlers:

- `GET /api/saved?kind=preset` returns `{ records }`; omitting kind also lists presets. Exact-loadout kinds are rejected.
- `POST /api/saved` accepts `{ kind: "preset", name, data }`, returning `{ record }` with status 201.
- `PATCH /api/saved/<uuid>` accepts `{ kind: "preset", name?, data? }`.
- `DELETE /api/saved/<uuid>?kind=preset` returns `{ deleted: true }`.

All require a verified app session. All writes additionally require the canonical same-origin `Origin` header. Create/update requests require a JSON content type and streamed body under 128 KiB; delete requests take no body. Strict Zod schemas reject client-supplied ownership fields; the owner comes from the signed session. Queries use positional parameters, and every list/update/delete constrains `user_id`. A missing entry and another user's entry both return 404. Incompatible experimental equipment is permitted after item references, numeric ranges, and category pools pass validation. Reusable randomizers filter weapons that support their configured upgrade range. The UI displays compatibility warnings.

Each account can save 200 randomizer presets. Creation uses a transaction and PostgreSQL advisory transaction lock so concurrent requests cannot evade the quota. A persistent per-account write counter limits create/update/delete attempts to 60 per minute across Vercel instances. No in-process or per-instance rate limiter is used. API responses containing account data are private and `no-store`.

The migration creates users, items, variants, compatibility rules, kit definitions, individual kit pools, saved loadouts, randomizer presets, upstream item cache, sync records, and account mutation counters. Foreign keys cascade user deletions and catalog relationships. Owner/update and category/rarity indexes serve the application queries. SQL migration files are checksum protected after application; make new migrations instead of changing applied files.

Run `npm run db:migrate`, then `npm run db:seed`. The seed is transactional and idempotent; it replaces reviewed catalog metadata and kit policy, so do not rerun it over deliberate operator edits without a backup. The seed creates no test users. Upgrades are represented as four variants per eligible weapon; values remain an estimate rather than a live trader or market price.

`npm run catalog:sync` is an explicit operator command, never a page-view fetch. It calls only the documented public MetaForge items endpoint, paginates sequentially below 20 calls/minute, identifies itself as ArcRandoms, validates the response, honors `429 Retry-After`, and writes all changes in one transaction. Raw upstream records retain source and update timestamps. Only existing reviewed items are updated, matched by the upstream ID in their source URL. It refreshes rarity, sell value, weight, stack size, approved MetaForge image URLs, and source timestamps. Reviewed capacity, ammunition, compatibility rules, and kit policies remain unchanged; operators must review those after game patches. New raw items require a reviewed catalog entry before becoming usable. This prevents undocumented upstream fields from creating invalid equipment combinations.

PostgreSQL integration tests execute the actual migration, idempotent seed, CRUD ownership queries, foreign keys, cascade behavior, SQL parameterization, and mutation limits in PGlite (PostgreSQL compiled to WebAssembly). These do not establish that an external PostgreSQL deployment or a GitHub OAuth callback has been provisioned or exercised.

Migration 002 adds kit pool metadata. Kit policies preserve per-item quantity caps, quantityRanges and isDefault flags through PostgreSQL caching. Light Impact Grenades use 3–5 and Adrenaline Shots use 2–4 in their paid pools. Pink policy revision 5 adds five default Shield Rechargers without a visual wheel. Old revisions fall back to bundled rules until reseeded. Historical saved_loadouts rows are not read or modified by application routes. No exact-build saving endpoint remains.
