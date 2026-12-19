import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import { SavedRepository } from '../src/lib/server/saved';
import type { Database } from '../src/lib/server/db';
import type { RandomizerPreset } from '../src/lib/types';

describe('account-data isolation against PostgreSQL', () => {
  const db = new PGlite();
  const repository = new SavedRepository(db as unknown as Database);
  let alice: string;
  let bob: string;
  const preset: RandomizerPreset = {
    slots: [
      { id: 'primary', category: 'weapon', pool: ['arpeggio'], min: 1, max: 1, optional: false },
    ],
  };
  beforeAll(async () => {
    await db.exec(await readFile('db/migrations/001_initial.sql', 'utf8'));
    const a = await db.query<{ id: string }>(
      "INSERT INTO users (provider,provider_account_id,name) VALUES ('github','alice','Alice') RETURNING id",
    );
    const b = await db.query<{ id: string }>(
      "INSERT INTO users (provider,provider_account_id,name) VALUES ('github','bob','Bob') RETURNING id",
    );
    alice = a.rows[0].id;
    bob = b.rows[0].id;
  }, 30_000);
  afterAll(async () => db.close());

  it('isolates list, update and delete for saved randomizers', async () => {
    await db.exec('BEGIN');
    const saved = await repository.create(alice, "Alice's entry", preset);
    await db.exec('COMMIT');
    expect((await repository.list(alice)).map((entry) => entry.id)).toContain(saved.id);
    expect(await repository.list(bob)).toEqual([]);
    expect(await repository.update(bob, saved.id, { name: 'Stolen' })).toBeNull();
    expect(await repository.delete(bob, saved.id)).toBe(false);
    expect((await repository.list(alice)).find((entry) => entry.id === saved.id)?.name).toBe(
      "Alice's entry",
    );
    expect((await repository.update(alice, saved.id, { name: 'Renamed' }))?.name).toBe('Renamed');
    expect(await repository.delete(alice, saved.id)).toBe(true);
  });

  it('parameterizes names and stores JSON without executing user input', async () => {
    const name = "'); DELETE FROM users; --";
    await db.exec('BEGIN');
    const saved = await repository.create(alice, name, preset);
    await db.exec('COMMIT');
    expect(saved.name).toBe(name);
    expect((await db.query('SELECT id FROM users')).rows).toHaveLength(2);
    await repository.delete(alice, saved.id);
  });
  it('does not expose or mutate historical exact-loadout records', async () => {
    await db.query('INSERT INTO saved_loadouts(user_id,name,data) VALUES ($1,$2,$3::jsonb)', [
      bob,
      'Historical build',
      JSON.stringify({ entries: [{ itemId: 'ferro', quantity: 1 }] }),
    ]);
    expect((await repository.list(bob)).some((record) => record.name === 'Historical build')).toBe(
      false,
    );
    expect(
      (await db.query('SELECT name FROM saved_loadouts WHERE user_id=$1', [bob])).rows,
    ).toEqual([{ name: 'Historical build' }]);
  });

  it('cascades only the deleted account records', async () => {
    await db.exec('BEGIN');
    await repository.create(alice, 'A', preset);
    const b = await repository.create(bob, 'B', preset);
    await db.exec('COMMIT');
    await db.query('DELETE FROM users WHERE id=$1', [alice]);
    expect(await repository.list(alice)).toEqual([]);
    expect((await repository.list(bob)).map((entry) => entry.id)).toEqual([b.id]);
  });

  it('enforces the shared persistent account mutation limit', async () => {
    for (let i = 0; i < 60; i++) await repository.consumeWriteLimit(bob);
    await expect(repository.consumeWriteLimit(bob)).rejects.toMatchObject({ status: 429 });
  });
});
