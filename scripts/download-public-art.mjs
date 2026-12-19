import fs from 'node:fs/promises';
import path from 'node:path';

// Offline asset preparation only. App visitors never call the provider directly.
const root = process.cwd();
const pages = await Promise.all(
  ['metaforge-snapshot.json', 'metaforge-snapshot-page2.json'].map(async (file) =>
    JSON.parse(await fs.readFile(path.join(root, 'data', file), 'utf8')),
  ),
);
const selected = new Set([
  'arpeggio-i',
  'il-toro-i',
  'burletta-i',
  'anvil-i',
  'venator-i',
  'torrente-i',
  'osprey-i',
  'tempest-i',
  'bettina-i',
  'bobcat-i',
  'hullcracker-i',
  'vulcano-i',
  'ferro-i',
  'stitcher-i',
  'jupiter-i',
  'equalizer-i',
  'combat-mk-1',
  'looting-mk-1',
  'tactical-mk-1',
  'combat-mk-2',
  'looting-mk-2',
  'tactical-mk-2',
  'combat-mk-3-aggressive',
  'combat-mk3-flanking',
  'tactical-mk3-defensive',
  'tactical-mk-3-healing',
  'looting-mk-3-safekeeper',
  'looting-mk-3-survivor',
  'light-shield',
  'medium-shield',
  'heavy-shield',
  'bandage',
  'herbal-bandage',
  'sterilized-bandage',
  'shield-recharger',
  'surge-shield-recharger',
  'adrenaline-shot',
  'vita-shot',
  'vita-spray',
  'defibrillator',
  'light-impact-grenade',
  'shrapnel-grenade',
  'smoke-grenade',
  'blaze-grenade',
  'heavy-fuze-grenade',
  'wolfpack',
  'seeker-grenade',
  'gas-grenade',
  'snap-blast-grenade',
  'door-blocker',
  'barricade-kit',
  'zipline',
  'binoculars',
  'photoelectric-cloak',
  'snap-hook',
  'light-ammo',
  'medium-ammo',
  'heavy-ammo',
  'shotgun-ammo',
  'launcher-ammo',
  'energy-ammo',
  'vertical-grip-i',
  'angled-grip-i',
  'compensator-i',
  'muzzle-brake-i',
  'silencer-i',
  'stable-stock-i',
  'extended-light-mag-i',
  'extended-medium-mag-i',
  'shotgun-choke-i',
]);
const seedPath = path.join(root, 'src', 'lib', 'seed-items.json');
const seed = JSON.parse(await fs.readFile(seedPath, 'utf8'));
for (const item of seed) selected.add(new URL(item.source).pathname.split('/').pop());
await fs.mkdir(path.join(root, 'public', 'items'), { recursive: true });
const manifest = [];
for (const item of pages.flatMap((page) => page.data).filter((item) => selected.has(item.id))) {
  const url = new URL(item.icon);
  if (url.protocol !== 'https:' || url.hostname !== 'static.metaforge.app')
    throw new Error('Unexpected asset origin');
  const file = `/items/${item.id}.png`;
  try {
    await fs.access(path.join(root, 'public', file));
  } catch {
    const response = await fetch(url, {
      headers: { 'User-Agent': 'ArcRandoms/1.0 (free unofficial loadout tool)' },
    });
    if (!response.ok || !response.headers.get('content-type')?.startsWith('image/'))
      throw new Error(`Asset failed: ${item.id}: ${response.status}`);
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.byteLength > 2_000_000) throw new Error('Unexpected image size');
    await fs.writeFile(path.join(root, 'public', file), bytes);
    console.log(`${item.id}: ${bytes.byteLength} bytes`);
    await new Promise((resolve) => setTimeout(resolve, 120));
  }
  manifest.push({
    id: item.id,
    name: item.name,
    file,
    source: item.icon,
    retrievedAt: '2026-12-18',
    providerUpdatedAt: item.updated_at,
  });
}
await fs.writeFile(
  path.join(root, 'public', 'items', 'manifest.json'),
  `${JSON.stringify(manifest, null, 2)}\n`,
);
for (const item of seed) {
  const rawId = new URL(item.source).pathname.split('/').pop();
  if (manifest.some((asset) => asset.id === rawId)) item.image = `/items/${rawId}.png`;
  else throw new Error(`Missing seed artwork: ${item.id}`);
}
await fs.writeFile(seedPath, `${JSON.stringify(seed, null, 2)}\n`);
