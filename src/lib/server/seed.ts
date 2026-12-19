import { CATALOG, KIT_DEFINITIONS } from '../catalog';
import type { Database } from './db';

export async function seedDatabase(client: Database) {
  for (const item of CATALOG) {
    await client.query(
      `INSERT INTO items (id, name, category, rarity, data, source_url, source_updated_at) VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7) ON CONFLICT (id) DO UPDATE SET name=EXCLUDED.name, category=EXCLUDED.category, rarity=EXCLUDED.rarity, data=EXCLUDED.data, source_url=EXCLUDED.source_url, source_updated_at=EXCLUDED.source_updated_at, cached_at=now()`,
      [
        item.id,
        item.name,
        item.category,
        item.rarity,
        JSON.stringify(item),
        item.source,
        item.updatedAt,
      ],
    );
  }
  // Insert all targets before their foreign-key relationships.
  for (const item of CATALOG) {
    if (item.category === 'weapon') {
      for (let level = 1; level <= (item.maxLevel ?? 4); level++)
        await client.query(
          'INSERT INTO variants (item_id, upgrade_level, data) VALUES ($1,$2,$3::jsonb) ON CONFLICT (item_id, upgrade_level) DO NOTHING',
          [item.id, level, JSON.stringify({ label: `${item.name} ${level}` })],
        );
    }
    await client.query('DELETE FROM compatibility_rules WHERE item_id=$1', [item.id]);
    const rules: Array<{ target?: string; type: string; data: unknown }> = [];
    if (item.compatibleShields)
      for (const shield of CATALOG.filter(
        (candidate) =>
          candidate.category === 'shield' &&
          candidate.shieldClass &&
          item.compatibleShields!.includes(candidate.shieldClass),
      ))
        rules.push({
          target: shield.id,
          type: 'shield',
          data: { shieldClass: shield.shieldClass },
        });
    if (item.category === 'weapon' && item.ammoType)
      for (const ammo of CATALOG.filter(
        (candidate) => candidate.category === 'ammo' && candidate.ammoType === item.ammoType,
      ))
        rules.push({ target: ammo.id, type: 'ammo', data: { ammoType: item.ammoType } });
    if (item.category === 'attachment')
      for (const weaponId of item.compatibleWeapons ?? [])
        rules.push({ target: weaponId, type: 'attachment', data: { slot: item.attachmentSlot } });
    if (item.capacity)
      rules.push({ type: 'capacity', data: { slots: item.capacity, weight: item.weightCapacity } });
    for (const rule of rules)
      await client.query(
        'INSERT INTO compatibility_rules (item_id,compatible_item_id,rule_type,data) VALUES ($1,$2,$3,$4::jsonb)',
        [item.id, rule.target ?? null, rule.type, JSON.stringify(rule.data)],
      );
  }
  await seedKitDefinitions(client);
}

/** Refresh only kit policies, retaining cached item edits and every account record. */
export async function seedKitDefinitions(client: Database) {
  for (const definition of Object.values(KIT_DEFINITIONS)) {
    const result = await client.query<{ id: string }>(
      `INSERT INTO kit_definitions (tier,name,description,data) VALUES ($1,$2,$3,$4::jsonb) ON CONFLICT (tier) DO UPDATE SET name=EXCLUDED.name,description=EXCLUDED.description,data=EXCLUDED.data,updated_at=now() RETURNING id`,
      [definition.tier, definition.name, definition.description, JSON.stringify(definition)],
    );
    const kitId = result.rows[0].id;
    await client.query('DELETE FROM kit_pools WHERE kit_definition_id=$1', [kitId]);
    for (const [poolIndex, pool] of definition.pools.entries())
      for (const itemId of pool.itemIds)
        await client.query(
          'INSERT INTO kit_pools (kit_definition_id,pool_index,category,item_id,minimum_quantity,maximum_quantity,metadata) VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb)',
          [
            kitId,
            poolIndex,
            pool.category,
            itemId,
            pool.min,
            pool.max,
            JSON.stringify({
              label: pool.label,
              quantityCaps: pool.quantityCaps,
              quantityRanges: pool.quantityRanges,
              itemWeights: pool.itemWeights,
              isDefault: pool.isDefault,
            }),
          ],
        );
  }
}
