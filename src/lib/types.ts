export type Rarity = 'common' | 'green' | 'blue' | 'pink' | 'legendary';
export type Category =
  'weapon' | 'augment' | 'shield' | 'ammo' | 'medical' | 'grenade' | 'utility' | 'attachment';
export type KitTier = 'green' | 'blue' | 'pink';
export interface Item {
  id: string;
  name: string;
  category: Category;
  rarity: Rarity;
  description: string;
  value: number;
  weight: number;
  stackSize: number;
  image?: string;
  ammoType?: string;
  shieldClass?: 'light' | 'medium' | 'heavy';
  compatibleShields?: Array<'light' | 'medium' | 'heavy'>;
  compatibleWeapons?: string[];
  attachmentSlot?: string;
  attachmentSlots?: string[];
  capacity?: number;
  weightCapacity?: number;
  maxLevel?: number;
  source: string;
  updatedAt: string;
}
export interface LoadoutEntry {
  itemId: string;
  quantity: number;
  level?: number;
  attachments?: string[];
}
export interface Loadout {
  entries: LoadoutEntry[];
  generatedAt: string;
  mode?: 'true-randomizer';
  tier?: KitTier;
  reveals?: RevealSelection[];
}
/** The complete resolved outcome of one wheel; presentation never chooses items. */
export interface RevealSelection {
  id: string;
  label: string;
  itemId?: string;
  quantity: number;
  eligibleItemIds: string[];
  level?: number;
  fixed?: boolean;
  isDefault?: boolean;
  kind?: 'item' | 'attachment';
  weaponId?: string;
  attachmentSlot?: string;
}
export interface PresetSlot {
  id: string;
  category: Category;
  pool: string[];
  fixedItemId?: string;
  min: number;
  max: number;
  optional: boolean;
  levelMin?: number;
  levelMax?: number;
  attachments?: string[];
}
export interface RandomizerPreset {
  slots: PresetSlot[];
}
export interface CustomRandomizerDraft {
  data: RandomizerPreset;
  name: string;
  savedId?: string;
}
export interface KitPool {
  category: Category | 'random';
  label?: string;
  itemIds: string[];
  min: number;
  max: number;
  quantityCaps?: Record<string, number>;
  quantityRanges?: Record<string, { min: number; max: number }>;
  /** Relative selection weights. Omitted items weigh 1; zero disables an item. */
  itemWeights?: Record<string, number>;
  isDefault?: boolean;
}
export interface AttachmentPolicy {
  maxRarity: Rarity;
  chance: number;
  weights: Partial<Record<Rarity | 'none', number>>;
}
export interface KitDefinition {
  tier: KitTier;
  name: string;
  description: string;
  pools: KitPool[];
  attachmentPolicy?: AttachmentPolicy;
  revision?: number;
}
export interface LoadoutAnalysis {
  slotsUsed: number;
  capacity: number;
  weight: number;
  weightCapacity: number;
  totalValue: number;
  warnings: string[];
}
export interface SavedRecord {
  id: string;
  name: string;
  kind: 'preset';
  data: RandomizerPreset;
  createdAt: string;
  updatedAt: string;
}
