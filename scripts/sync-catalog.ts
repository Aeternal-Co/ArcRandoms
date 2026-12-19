import { assertScriptEnvironment } from './env';
import { setTimeout as pause } from 'node:timers/promises';
import { CATALOG } from '../src/lib/catalog';
import { getPool, closePool, transaction } from '../src/lib/server/db';
import { formatDatabaseError } from '../src/lib/server/db-errors';
import { catalogItemSchema } from '../src/lib/server/catalog';
import {
  mergeUpstreamItem,
  upstreamIdForItem,
  upstreamPageSchema,
  type UpstreamItem,
} from '../src/lib/server/upstream';

const source = 'https://metaforge.app/api/arc-raiders/items';

async function fetchPage(page: number): Promise<ReturnType<typeof upstreamPageSchema.parse>> {
  const contact = process.env.METAFORGE_CONTACT_URL;
  const userAgent = `ArcRandoms/1.0${contact && /^https?:\/\/[^\s]+$/.test(contact) ? ` (${contact})` : ''}`;
  for (let attempt = 0; attempt < 3; attempt++) {
    const response = await fetch(`${source}?page=${page}&limit=1000`, {
      headers: { 'User-Agent': userAgent, Accept: 'application/json' },
      signal: AbortSignal.timeout(30_000),
    });
    if (response.status === 429) {
      const retry = response.headers.get('Retry-After');
      const seconds =
        retry && /^\d+$/.test(retry)
          ? Number(retry)
          : retry
            ? Math.ceil((Date.parse(retry) - Date.now()) / 1000)
            : 60;
      if (!Number.isFinite(seconds) || seconds > 60 || attempt === 2)
        throw new Error('MetaForge rate limit reached. Retry the sync later.');
      await pause(Math.max(1, seconds) * 1000);
      continue;
    }
    if (!response.ok) throw new Error(`MetaForge returned HTTP ${response.status}.`);
    const parsed = upstreamPageSchema.parse(await response.json());
    if (parsed.pagination.page !== page) throw new Error('MetaForge returned an unexpected page.');
    return parsed;
  }
  throw new Error('MetaForge request could not complete.');
}

async function main() {
  assertScriptEnvironment();
  // Verify DB configuration before making an upstream request.
  const pool = getPool();
  await pool.query('SELECT 1 FROM upstream_item_cache LIMIT 1');
  const remote: UpstreamItem[] = [];
  for (let page = 1; page <= 20; page++) {
    if (page > 1) await pause(3_100); // below the documented 20 requests/minute free limit
    const parsed = await fetchPage(page);
    remote.push(...parsed.data);
    if (!parsed.pagination.hasNextPage) break;
    if (page === 20)
      throw new Error('Catalog pagination exceeded the safety limit. No changes were written.');
  }
  const byId = new Map(remote.map((item) => [item.id, item]));
  const stored = await pool.query<{ data: unknown }>('SELECT data FROM items');
  const curated = stored.rows.length
    ? stored.rows.map((row) => catalogItemSchema.parse(row.data))
    : CATALOG;
  let refreshed = 0;
  await transaction(async (client) => {
    for (const item of remote) {
      await client.query(
        `INSERT INTO upstream_item_cache (id,data,source_url,source_updated_at) VALUES ($1,$2::jsonb,$3,$4) ON CONFLICT (id) DO UPDATE SET data=EXCLUDED.data,source_url=EXCLUDED.source_url,source_updated_at=EXCLUDED.source_updated_at,cached_at=now()`,
        [
          item.id,
          JSON.stringify(item),
          source,
          item.updated_at && Number.isFinite(Date.parse(item.updated_at))
            ? new Date(item.updated_at).toISOString()
            : null,
        ],
      );
    }
    for (const local of curated) {
      const upstreamId = upstreamIdForItem(local);
      const upstream = upstreamId ? byId.get(upstreamId) : undefined;
      if (!upstream) continue;
      const merged = mergeUpstreamItem(local, upstream);
      await client.query(
        `INSERT INTO items (id,name,category,rarity,data,source_url,source_updated_at) VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7) ON CONFLICT (id) DO UPDATE SET rarity=EXCLUDED.rarity,data=EXCLUDED.data,source_updated_at=EXCLUDED.source_updated_at,cached_at=now()`,
        [
          merged.id,
          merged.name,
          merged.category,
          merged.rarity,
          JSON.stringify(merged),
          merged.source,
          merged.updatedAt,
        ],
      );
      refreshed++;
    }
    await client.query('INSERT INTO catalog_syncs (source_url,item_count) VALUES ($1,$2)', [
      source,
      remote.length,
    ]);
  });
  console.log(
    `Cached ${remote.length} public MetaForge records; refreshed ${refreshed} reviewed items. Compatibility and kit policy were preserved.`,
  );
}
main()
  .catch((error) => {
    console.error(
      error instanceof Error &&
        /^MetaForge (rate limit reached\. Retry the sync later\.|returned HTTP \d{3}\.|returned an unexpected page\.|request could not complete\.)$/.test(
          error.message,
        )
        ? error.message
        : formatDatabaseError(error, 'Catalog sync') + ' Existing cached data was retained.',
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    try {
      await closePool();
    } catch (error) {
      console.error(formatDatabaseError(error, 'Catalog sync'));
      process.exitCode = 1;
    }
  });
