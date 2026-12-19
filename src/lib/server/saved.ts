import type { QueryResultRow } from 'pg';
import type { Database } from './db';
import type { RandomizerPreset, SavedRecord } from '../types';
import { HttpError } from './http';

interface SavedRow extends QueryResultRow {
  id: string;
  name: string;
  data: RandomizerPreset;
  created_at: Date | string;
  updated_at: Date | string;
}
function toRecord(row: SavedRow): SavedRecord {
  return {
    id: row.id,
    name: row.name,
    data: row.data,
    kind: 'preset',
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

/** No application query accesses the historical exact-loadout table. */
export class SavedRepository {
  constructor(private db: Database) {}
  async list(ownerId: string): Promise<SavedRecord[]> {
    const result = await this.db.query<SavedRow>(
      'SELECT id, name, data, created_at, updated_at FROM randomizer_presets WHERE user_id = $1 ORDER BY updated_at DESC LIMIT 200',
      [ownerId],
    );
    return result.rows.map(toRecord);
  }
  async create(ownerId: string, name: string, data: RandomizerPreset): Promise<SavedRecord> {
    await this.db.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [ownerId]);
    const count = await this.db.query<{ count: string }>(
      'SELECT count(*)::text AS count FROM randomizer_presets WHERE user_id = $1',
      [ownerId],
    );
    if (Number(count.rows[0].count) >= 200)
      throw new HttpError(
        409,
        'You have reached the limit of 200 saved randomizers. Delete one to save another.',
      );
    const result = await this.db.query<SavedRow>(
      'INSERT INTO randomizer_presets (user_id, name, data) VALUES ($1, $2, $3::jsonb) RETURNING id, name, data, created_at, updated_at',
      [ownerId, name, JSON.stringify(data)],
    );
    return toRecord(result.rows[0]);
  }
  async update(
    ownerId: string,
    id: string,
    patch: { name?: string; data?: RandomizerPreset },
  ): Promise<SavedRecord | null> {
    const result = await this.db.query<SavedRow>(
      'UPDATE randomizer_presets SET name = COALESCE($3, name), data = COALESCE($4::jsonb, data), updated_at = now() WHERE id = $1 AND user_id = $2 RETURNING id, name, data, created_at, updated_at',
      [id, ownerId, patch.name ?? null, patch.data ? JSON.stringify(patch.data) : null],
    );
    return result.rows[0] ? toRecord(result.rows[0]) : null;
  }
  async delete(ownerId: string, id: string): Promise<boolean> {
    const result = await this.db.query(
      'DELETE FROM randomizer_presets WHERE id = $1 AND user_id = $2 RETURNING id',
      [id, ownerId],
    );
    return result.rows.length > 0;
  }
  async consumeWriteLimit(ownerId: string): Promise<void> {
    const result = await this.db.query<{ count: number }>(
      `INSERT INTO account_write_limits (user_id, window_started_at, count) VALUES ($1, date_trunc('minute', now()), 1) ON CONFLICT (user_id) DO UPDATE SET count = CASE WHEN account_write_limits.window_started_at < date_trunc('minute', now()) THEN 1 ELSE account_write_limits.count + 1 END, window_started_at = date_trunc('minute', now()) RETURNING count`,
      [ownerId],
    );
    if (result.rows[0].count > 60)
      throw new HttpError(429, 'Too many changes. Please wait one minute and try again.');
  }
}
