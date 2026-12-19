import { z } from 'zod';
import type { Database } from './db';

const sessionSchema = z
  .object({
    user: z.object({
      id: z.string().min(1).max(200),
      name: z.string().nullable().optional(),
      email: z.string().nullable().optional(),
    }),
    session: z.object({
      id: z.string().min(1),
      userId: z.string(),
      expiresAt: z.union([z.string(), z.date()]),
    }),
  })
  .refine(
    ({ user, session }) =>
      session.userId === user.id && new Date(session.expiresAt).getTime() > Date.now(),
  );

/** Only pass the session returned by the server-side Neon SDK, never browser-supplied identity data. */
export async function userForNeonSession(database: Database, issuer: string, session: unknown) {
  const parsed = sessionSchema.safeParse(session);
  if (!parsed.success) return null;
  const { user } = parsed.data;
  const result = await database.query<{ id: string; name: string | null; email: string | null }>(
    `INSERT INTO users (provider, auth_issuer, provider_account_id, name, email)
     VALUES ('neon', $1, $2, $3, $4)
     ON CONFLICT (provider, auth_issuer, provider_account_id) DO UPDATE
     SET name = EXCLUDED.name, email = EXCLUDED.email, updated_at = now()
     RETURNING id, name, email`,
    [issuer, user.id, user.name?.slice(0, 200) ?? null, user.email?.slice(0, 320) ?? null],
  );
  return result.rows[0] ?? null;
}
