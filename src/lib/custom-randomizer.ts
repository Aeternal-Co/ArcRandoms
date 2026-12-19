import { CATALOG, isRandomItemEligible } from './catalog';
import type { RandomizerPreset } from './types';

export const CUSTOM_RANDOMIZER_DRAFT_KEY = 'arc-randomizer-draft';

export function reviewedPreset(preset: RandomizerPreset): RandomizerPreset {
  const excluded = (id: string) => {
    const item = CATALOG.find((candidate) => candidate.id === id);
    return item ? !isRandomItemEligible(item) : /^hullcracker(?:-|$)/i.test(id);
  };
  return {
    slots: preset.slots.map((slot) => ({
      ...slot,
      pool: slot.pool.filter((id) => !excluded(id)),
      ...(slot.fixedItemId && excluded(slot.fixedItemId) ? { fixedItemId: undefined } : {}),
    })),
  };
}
