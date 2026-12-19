import type { Item, Loadout, RevealSelection } from './types';

export const CASE_SPIN_MS = 5_000;
export const CASE_STAGGER_MS = 500;
export const CASE_HOLD_MS = 500;
export const CASE_WINNER_INDEX = 48;
export const CASE_CARD_WIDTH = 132;
export const CASE_CARD_GAP = 10;
export const DISCOVERY_STEP_MS = 75;
export const DISCOVERY_SCAN_MS = 520;
export function discoveryDelay(index: number): number {
  return Math.min(Math.max(0, index) * DISCOVERY_STEP_MS, 1_200);
}

export interface RevealCard {
  item?: Item;
  winner: boolean;
}

/** Defaults, ammunition and weapon modifications are applied without a visual wheel. */
export function getVisibleReveals(loadout: Loadout, catalog: Item[]): RevealSelection[] {
  return (loadout.reveals ?? []).filter((selection) => {
    const category = catalog.find((item) => item.id === selection.itemId)?.category;
    const ammoSlot =
      selection.eligibleItemIds.length > 0 &&
      selection.eligibleItemIds.every(
        (id) => catalog.find((item) => item.id === id)?.category === 'ammo',
      );
    return (
      !selection.isDefault &&
      selection.kind !== 'attachment' &&
      category !== 'attachment' &&
      category !== 'ammo' &&
      !ammoSlot
    );
  });
}

/** Build presentation only. The actual winner is already fixed by the engine. */
export function createRevealStrip(
  selection: RevealSelection,
  catalog: Item[],
  salt = 0,
): RevealCard[] {
  const eligible = selection.eligibleItemIds.flatMap((id) => {
    const item = catalog.find((candidate) => candidate.id === id);
    return item ? [item] : [];
  });
  const winner = catalog.find((item) => item.id === selection.itemId);
  const options: Array<Item | undefined> = eligible.length ? eligible : [winner];
  if (selection.kind === 'attachment' && !selection.fixed) options.push(undefined);
  function decoration(index: number): Item | undefined {
    return options[(index * 7 + salt * 3 + Math.floor(index / 5)) % options.length];
  }
  return Array.from({ length: CASE_WINNER_INDEX + 8 }, (_, index) => ({
    item: index === CASE_WINNER_INDEX ? winner : decoration(index),
    winner: index === CASE_WINNER_INDEX,
  }));
}

export function revealQuantity(selection: RevealSelection, item?: Item): string {
  if (!item) return 'Not equipped';
  if (item.category === 'weapon')
    return `Level ${['', 'I', 'II', 'III', 'IV'][selection.level ?? 1] ?? selection.level}`;
  if (item.category === 'ammo') {
    const stacks = Math.ceil(selection.quantity / item.stackSize);
    return `×${selection.quantity} · ${stacks} ${stacks === 1 ? 'stack' : 'stacks'}`;
  }
  return `×${selection.quantity}`;
}
