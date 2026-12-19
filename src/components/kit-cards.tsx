'use client';
import Link from 'next/link';
import { Dice5, Shield, Target, Zap } from 'lucide-react';
import { useApp } from './app-provider';
import type { KitTier } from '@/lib/types';
import { ItemArt } from './item-art';

const info = {
  green: {
    label: 'UNCOMMON',
    name: 'Green Kit',
    description: 'Uncommon weapon and augment, light shield, and one stack of ammo.',
    icon: Shield,
    weapon: 'burletta',
  },
  blue: {
    label: 'RARE',
    name: 'Blue Kit',
    description: 'Rare weapon and augment, compatible shield, and two stacks of ammo.',
    icon: Target,
    weapon: 'venator',
  },
  pink: {
    label: 'EPIC',
    name: 'Pink Kit',
    description: 'Epic weapon and augment, medium or heavy shield, and three stacks of ammo.',
    icon: Zap,
    weapon: 'tempest',
  },
};
export function KitCards() {
  const { items } = useApp();
  return (
    <div className="kit-grid">
      {(['green', 'blue', 'pink'] as KitTier[]).map((tier) => {
        const data = info[tier];
        const Icon = data.icon;
        const weapon =
          items.find((i) => i.id === data.weapon) ??
          items.find((i) => i.category === 'weapon' && i.rarity === tier);
        return (
          <article key={tier} className={`kit-card tier-${tier}`}>
            <div className="kit-card-top">
              <span>
                <span className="rarity-square" />
                {data.label}
              </span>
              <Icon size={18} />
            </div>
            <div className="kit-art">
              <div className="kit-art-grid" />
              <span className="kit-ghost" aria-hidden="true">
                {tier === 'green' ? 'I' : tier === 'blue' ? 'II' : 'III'}
              </span>
              {weapon && <ItemArt item={weapon} large />}
              <span className="kit-art-caption">LEVEL I / {tier.toUpperCase()} TIER</span>
            </div>
            <div className="kit-card-copy">
              <h3>{data.name}</h3>
              <p>{data.description}</p>
              <Link href={`/kits/${tier}`} className="button kit-button">
                <Dice5 size={17} /> Roll a {tier} kit
              </Link>
            </div>
          </article>
        );
      })}
    </div>
  );
}
