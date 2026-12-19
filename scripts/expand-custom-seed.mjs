import fs from 'node:fs/promises';
const pages = await Promise.all(
  ['data/metaforge-snapshot.json', 'data/metaforge-snapshot-page2.json'].map(async (file) =>
    JSON.parse(await fs.readFile(file, 'utf8')),
  ),
);
const seedPath = 'src/lib/seed-items.json';
const seed = JSON.parse(await fs.readFile(seedPath, 'utf8'));
const existingSources = new Set(seed.map((item) => new URL(item.source).pathname.split('/').pop()));
const rarity = {
  Common: 'common',
  Uncommon: 'green',
  Rare: 'blue',
  Epic: 'pink',
  Legendary: 'legendary',
};
for (const raw of pages.flatMap((page) => page.data)) {
  if (existingSources.has(raw.id) || !['Modification', 'Quick Use'].includes(raw.item_type))
    continue;
  if (
    /^integrated-/.test(raw.id) ||
    !rarity[raw.rarity] ||
    !Number.isFinite(raw.value) ||
    !Number.isFinite(raw.stat_block?.weight) ||
    !(raw.stat_block?.stackSize > 0)
  )
    continue;
  const attachment = raw.item_type === 'Modification';
  const category = attachment
    ? 'attachment'
    : /bandage|vita|recharger|defibrillator|fruit.mix|agave.juice/i.test(raw.name)
      ? 'medical'
      : /grenade|mine|wolfpack|deadline|showstopper|trigger|surge.coil|trailblazer/i.test(raw.name)
        ? 'grenade'
        : 'utility';
  const item = {
    id: raw.id,
    name: raw.name,
    category,
    rarity: rarity[raw.rarity],
    description: attachment
      ? `${raw.description ?? raw.name} Attachment compatibility has not been verified; this experimental selection is allowed.`
      : (raw.description ?? raw.name),
    value: raw.value,
    weight: raw.stat_block.weight,
    stackSize: raw.stat_block.stackSize,
    image: raw.icon,
    source: `https://metaforge.app/arc-raiders/database/item/${raw.id}`,
    updatedAt: raw.updated_at,
  };
  if (attachment)
    item.attachmentSlot = /grip/i.test(raw.name)
      ? 'underbarrel'
      : /mag/i.test(raw.name)
        ? 'magazine'
        : /stock/i.test(raw.name)
          ? 'stock'
          : /converter|splitter/i.test(raw.name)
            ? 'internal'
            : 'muzzle';
  seed.push(item);
}
for (const item of seed) if (item.attachmentSlot === 'barrel') item.attachmentSlot = 'muzzle';
await fs.writeFile(seedPath, `${JSON.stringify(seed, null, 2)}\n`);
console.log(`Custom catalog expanded to ${seed.length} items.`);
