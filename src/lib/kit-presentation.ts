import type { KitTier } from './types';

/** User-defined kit prices in the game's Coins currency. */
export const KIT_PRESENTATION: Record<KitTier, { name: string; price: number; rollLabel: string }> =
  {
    green: { name: 'Uncommon', price: 20_000, rollLabel: 'Roll an uncommon kit' },
    blue: { name: 'Rare', price: 35_000, rollLabel: 'Roll a rare kit' },
    pink: { name: 'Epic', price: 50_000, rollLabel: 'Roll an epic kit' },
  };
