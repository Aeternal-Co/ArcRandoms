'use client';
import { RollLink } from './roll-link';
import { Dice5 } from 'lucide-react';
import { useApp } from './app-provider';
import type { KitTier } from '@/lib/types';
import { ItemArt } from './item-art';
import { CoinAmount } from './coin-amount';
import { KIT_PRESENTATION } from '@/lib/kit-presentation';

const info = {
  green: {
    weapon: 'burletta',
  },
  blue: {
    weapon: 'venator',
  },
  pink: {
    weapon: 'tempest',
  },
};
export function KitCards() {
  const { items, kits } = useApp();
  return (
    <div className="kit-grid">
      {(['green', 'blue', 'pink'] as KitTier[]).map((tier) => {
        const data = info[tier];
        const presentation = KIT_PRESENTATION[tier];
        const weapon =
          items.find((i) => i.id === data.weapon) ??
          items.find((i) => i.category === 'weapon' && i.rarity === tier);
        return (
          <article key={tier} className={`kit-card tier-${tier}`}>
            <div className="kit-card-top">
              <span>
                <span className="rarity-square" />
                {presentation.name.toUpperCase()}
              </span>
              <div className="kit-price">
                <CoinAmount amount={presentation.price} />
              </div>
            </div>
            <div className="kit-art">
              <div className="kit-art-grid" />
              <span className="kit-ghost" aria-hidden="true">
                {tier === 'green' ? 'I' : tier === 'blue' ? 'II' : 'III'}
              </span>
              {weapon && <ItemArt item={weapon} large />}
              <span className="kit-art-caption">
                LEVEL I / {presentation.name.toUpperCase()} TIER
              </span>
            </div>
            <div className="kit-card-copy">
              <h3>{presentation.name} Kit</h3>
              <p>{kits[tier].description}</p>
              <RollLink href={`/kits/${tier}`} className="button kit-button">
                <Dice5 size={17} /> {presentation.rollLabel}
              </RollLink>
            </div>
          </article>
        );
      })}
    </div>
  );
}
