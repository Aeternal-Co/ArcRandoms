/** The exact requested video could not be verified on 2026-12-18.
 * Configure only after checking the title and uploader on YouTube.
 */
const videoId = process.env.NEXT_PUBLIC_JFRITZ_VIDEO_ID;
export const FEATURED_VIDEO_ID: string | undefined =
  videoId && /^[A-Za-z0-9_-]{11}$/.test(videoId) ? videoId : undefined;
export const OFFICIAL_GAME_LOGO = '/brand/arc-raiders.svg';

const aliases: Record<string, string> = {
  anvil: 'anvil-i',
  arpeggio: 'arpeggio-i',
  'il-toro': 'il-toro-i',
  venator: 'venator-i',
  torrente: 'torrente-i',
  osprey: 'osprey-i',
  tempest: 'tempest-i',
  bettina: 'bettina-i',
  bobcat: 'bobcat-i',
  hullcracker: 'hullcracker-i',
  vulcano: 'vulcano-i',
  ferro: 'ferro-i',
  stitcher: 'stitcher-i',
  burletta: 'burletta-i',
  jupiter: 'jupiter-i',
  equalizer: 'equalizer-i',
  'combat-mk1': 'combat-mk-1',
  'combat-mk2': 'combat-mk-2',
  'combat-mk3': 'combat-mk-3-aggressive',
  'looting-mk1': 'looting-mk-1',
  'looting-mk2': 'looting-mk-2',
  'looting-mk3': 'looting-mk-3-safekeeper',
  'tactical-mk1': 'tactical-mk-1',
  'tactical-mk2': 'tactical-mk-2',
  'tactical-mk3': 'tactical-mk3-defensive',
  'combat-mk3-aggressive': 'combat-mk-3-aggressive',
  'looting-mk3-cautious': 'looting-mk-3-cautious',
  'looting-mk3-safekeeper': 'looting-mk-3-safekeeper',
  'looting-mk3-survivor': 'looting-mk-3-survivor',
  'tactical-mk3-healing': 'tactical-mk-3-healing',
  'tactical-mk3-revival': 'tactical-mk-3-revival',
  'tactical-mk3-smoke': 'tactical-mk-3-smoke',
  'energy-clip': 'energy-ammo',
  renegade: 'renegade-i',
  hairpin: 'hairpin-i',
  kettle: 'kettle-i',
  rattler: 'rattler-i',
};

/** Local copies of the official item renderings exposed by the public MetaForge API.
 * Full provenance is in public/items/manifest.json and docs/SOURCES.md.
 */
export function itemArt(id: string): string {
  return `/items/${aliases[id] ?? id}.png`;
}
