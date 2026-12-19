# Authentication setup

Arc Randoms supports email/password signup and login, email verification, password recovery, Google sign-in, and sign-out through Neon Managed Better Auth. The official `@neon/auth` SDK manages the provider connection and cookies. Guest kit rolls and custom randomizers remain public.

## Enable Neon Auth

1. Open your existing project in the [Neon Console](https://console.neon.tech). Select the same branch as the app's `DATABASE_URL`.
2. Open Auth / Better Auth and enable it. In current Neon documentation the Auth URL is under **Settings → Better Auth → Project Info**. Copy that URL; it is an HTTPS service address ending in a database/auth path, not the PostgreSQL connection string. See [the official Next.js guide](https://neon.com/docs/auth/quick-start/nextjs-api-only).
3. Enable email/password sign-up and sign-in. Enable **Verify at Sign-up**. Choose verification codes for the shared email provider; verification links require a custom email provider. The app handles codes and links. See [email verification](https://neon.com/docs/auth/guides/email-verification).
4. Configure email delivery and the application name as Arc Randoms. Test both verification and password reset emails before opening registration to other players. Enable **Revoke sessions on password reset** in Neon so a successful reset invalidates existing sessions; the app always checks the upstream session for saved-data access. See [password reset](https://neon.com/docs/auth/guides/password-reset).
5. Add the final app origin, such as `https://arc-randoms.example`, to trusted domains. Use only the intended origins. Localhost is supported for development. Use `http://localhost:3000` consistently with the app's canonical origin. See [trusted domains](https://neon.com/docs/auth/guides/configure-domains).

Edit the existing private `.env.local` beside `package.json`; preserve its database settings:

```dotenv
NEXTAUTH_URL=http://localhost:3000
NEON_AUTH_BASE_URL=https://YOUR_NEON_AUTH_ENDPOINT/neondb/auth
NEON_AUTH_COOKIE_SECRET=YOUR_DISTINCT_RANDOM_SECRET
NEON_AUTH_GOOGLE_ENABLED=false
```

Use the actual URL from Neon. Generate a secret once if it is empty:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

Keep secrets out of Git and chat. The cookie secret stays on the server; it must not use a `NEXT_PUBLIC_` prefix. This workspace's `.env.local` has a private secret prepared, so an existing nonempty value can be retained.

Apply the app migration using a direct/session PostgreSQL URL, then start the app:

```powershell
npm.cmd run db:migrate
npm.cmd run dev
```

Migration 003 changes only the app identity schema and preserves existing account IDs, saved presets, and historical loadouts. Neon creates/manages its own authentication tables when Auth is enabled; app migrations do not create or modify Neon's private schema. A catalog reseed is unnecessary for authentication alone.

## Google sign-in

1. In Neon Auth, configure Google as an OAuth provider. Shared development Google keys are available for testing; use your own OAuth application for production.
2. In Google Cloud Console create a Web application OAuth client. Configure its consent screen/branding and testing or publishing settings for the intended users.
3. Register this exact authorized redirect URI, using the Auth URL for the selected branch:

   ```text
   {NEON_AUTH_BASE_URL}/callback/google
   ```

4. Put the Google Client ID and Client Secret in Neon's Google provider settings. They are not frontend environment variables. Follow [Neon's OAuth guide](https://neon.com/docs/auth/guides/setup-oauth), including replacing shared keys before production.
5. Set `NEON_AUTH_GOOGLE_ENABLED=true` in `.env.local` and restart. The flag exposes the Google button; it does not configure the provider by itself.

After Google authorization, Neon returns to the app's `/auth/callback` route. The SDK's middleware exchanges the session verifier and sets the app-domain cookies before redirecting to My Randomizers. Only that callback runs the auth proxy; guest pages and randomizers are public. The provider callback registered with Google is the Neon URL above, not `/auth/callback` on the application.

## Vercel

Set `DATABASE_URL` (pooled for app traffic), `DATABASE_SSL=true`, `NEXTAUTH_URL=https://YOUR_FINAL_DOMAIN`, `NEON_AUTH_BASE_URL`, `NEON_AUTH_COOKIE_SECRET`, and `NEON_AUTH_GOOGLE_ENABLED` in the deployment environment. Redeploy after changing values. Auth configuration must be available to the deployment; missing configuration leaves guest mode working and account controls disabled.

Use separate database/auth branches and cookie secrets for production and previews. Add each intended HTTPS app origin to Neon and the corresponding Neon callback to Google. Run app migrations separately using the direct connection for the correct branch; builds never apply migrations.

### Activate arcrandoms.vercel.app

The local `.env.local` now contains the existing Neon Auth URL under `NEON_AUTH_BASE_URL`, a private cookie secret, and `NEXTAUTH_URL=http://localhost:3000`. The Neon service URL had been entered as `NEXTAUTH_URL`; these are different addresses and cannot be substituted for each other.

The ignored private file `.env.vercel-auth.local` contains production values with a separate cookie secret. Open it locally and copy its four entries into the **Production** environment variables of the Arc Randoms Vercel project. Set `NEXTAUTH_URL` to exactly `https://arcrandoms.vercel.app`, without a path. Keep the existing database settings. Keep the cookie secret private and mark it as sensitive. Neither private environment file belongs in source control.

In the same Neon Auth branch, open **Auth → Configuration → Domains** and add exactly `https://arcrandoms.vercel.app`. At the December 19 activation check, the live service rejected that origin with `INVALID_ORIGIN`; localhost was accepted. Enabling Auth alone does not add the website's domain. See [Neon's trusted-domain instructions](https://neon.com/docs/auth/guides/configure-domains).

Deploy the current application source after adding the variables, or redeploy it if the current source is already deployed. Environment changes apply only to new deployments, as described in [Vercel's environment-variable documentation](https://vercel.com/docs/environment-variables/managing-environment-variables). The deployed app's `/api/account` should then return `configured: true`, `authMode: "neon"`, and `methods.emailPassword: true` for a guest. The signup and login pages are `/signup` and `/signin`. Complete the live email checks below before opening registration publicly.

Google remains disabled until a production Google OAuth application is configured in Neon. Email/password accounts do not need Google credentials.

## Existing GitHub accounts

The original GitHub-only NextAuth mode remains available when all `NEON_AUTH_*` settings are absent or empty and these are configured:

```dotenv
NEXTAUTH_URL=https://YOUR_APP_DOMAIN
NEXTAUTH_SECRET=YOUR_RANDOM_32_PLUS_CHARACTER_SECRET
GITHUB_ID=YOUR_GITHUB_CLIENT_ID
GITHUB_SECRET=YOUR_GITHUB_CLIENT_SECRET
```

The legacy provider callback remains `https://YOUR_APP_DOMAIN/api/auth/callback/github`. GitHub continues to use state/PKCE and encrypted seven-day JWT sessions.

Auth modes are alternatives. Selecting Neon retains legacy database records but does not automatically give a Neon login access to an old GitHub account's presets. App ownership uses `(provider, auth issuer, provider subject)`; matching email addresses never merge accounts. A populated installation that needs identity linking requires a separately reviewed linking/migration process with proof of both identities. Re-enabling legacy mode restores login through the original GitHub identity.

Deleting only an app user row removes that owner's presets but does not delete a Neon identity; an active verified Neon identity can create a new empty app profile. Revoke/disable/delete the identity in Neon as part of account removal.

## Live checks

The automated suite uses mocked authentication responses in the browser and actual PostgreSQL statements in PGlite. It verifies SDK request shapes, form errors, callbacks, recovery, session rejection, migration preservation, and ownership boundaries. It does not send real verification emails or complete a real Google authorization.

After configuring Neon, use two accounts you control to check signup, verification delivery, login, logout, reset delivery, reset-session revocation, Google consent/callback, and private preset create/edit/delete. Confirm that each account sees only its own presets and that guest randomization remains available. Do not log passwords, cookies, reset tokens, connection strings, or raw upstream errors.
