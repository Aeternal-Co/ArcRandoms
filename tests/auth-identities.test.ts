import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { readFile, readdir } from 'node:fs/promises';
import { userForNeonSession } from '../src/lib/server/auth-identities';
import { SavedRepository } from '../src/lib/server/saved';
import type { Database } from '../src/lib/server/db';

describe('Neon identities and saved-data ownership in PostgreSQL', () => {
  const db = new PGlite();
  const database = db as unknown as Database;
  const repository = new SavedRepository(database);
  const issuer = 'https://auth.example/neondb/auth';
  let legacyId: string;
  function session(id: string) {
    return {
      user: { id, name: 'Raider', email: 'same@example.test' },
      session: {
        id: 'session',
        userId: id,
        expiresAt: new Date(Date.now() + 3600000).toISOString(),
      },
    };
  }
  beforeAll(async () => {
    for (const name of (await readdir('db/migrations'))
      .filter((name) => name.endsWith('.sql'))
      .sort()) {
      if (name === '003_neon_auth.sql') {
        const legacy = await db.query<{ id: string }>(
          "INSERT INTO users(provider,provider_account_id,email) VALUES ('github','alice','same@example.test') RETURNING id",
        );
        legacyId = legacy.rows[0].id;
        await db.query(
          'INSERT INTO randomizer_presets(user_id,name,data) VALUES ($1,$2,$3::jsonb)',
          [legacyId, 'Legacy rules', JSON.stringify({ slots: [] })],
        );
      }
      await db.exec(await readFile(`db/migrations/${name}`, 'utf8'));
    }
  }, 30_000);
  afterAll(() => db.close());
  it('reuses the same immutable provider identity without linking by email', async () => {
    const a = await userForNeonSession(database, issuer, session('alice'));
    const again = await userForNeonSession(database, issuer, session('alice'));
    const b = await userForNeonSession(database, issuer, session('bob'));
    const otherProject = await userForNeonSession(
      database,
      'https://other.example/auth',
      session('alice'),
    );
    const github = await db.query<{ id: string }>(
      "SELECT id FROM users WHERE provider='github' AND provider_account_id='alice'",
    );
    expect(again?.id).toBe(a?.id);
    expect(new Set([a?.id, b?.id, otherProject?.id, github.rows[0].id]).size).toBe(4);
    await db.exec('BEGIN');
    const saved = await repository.create(a!.id, 'Private rules', {
      slots: [
        { id: 'weapon', category: 'weapon', pool: ['arpeggio'], min: 1, max: 1, optional: false },
      ],
    });
    await db.exec('COMMIT');
    for (const user of [b!.id, otherProject!.id, github.rows[0].id]) {
      expect((await repository.list(user)).some((record) => record.id === saved.id)).toBe(false);
      expect(await repository.update(user, saved.id, { name: 'Wrong owner' })).toBeNull();
      expect(await repository.delete(user, saved.id)).toBe(false);
    }
    expect((await repository.list(a!.id))[0].name).toBe('Private rules');
  });
  it('rejects expired, mismatched, and incomplete sessions before inserting an identity', async () => {
    const count = (await db.query('SELECT id FROM users')).rows.length;
    const expired = session('expired');
    expired.session.expiresAt = new Date(0).toISOString();
    const mismatched = session('one');
    mismatched.session.userId = 'two';
    for (const value of [null, {}, { user: { id: 'forged' } }, expired, mismatched])
      expect(await userForNeonSession(database, issuer, value)).toBeNull();
    expect((await db.query('SELECT id FROM users')).rows.length).toBe(count);
  });
  it('parameterizes identity fields and preserves legacy records through migration', async () => {
    const data = session("'); DELETE FROM users; --");
    data.user.name = '<script>unsafe</script>';
    const user = await userForNeonSession(database, issuer, data);
    expect(user?.name).toBe(data.user.name);
    expect((await db.query("SELECT id FROM users WHERE provider='github'")).rows).toHaveLength(1);
    expect((await repository.list(legacyId))[0].name).toBe('Legacy rules');
  });
});
