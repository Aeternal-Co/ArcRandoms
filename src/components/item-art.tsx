'use client';
import { useState } from 'react';
import {
  Backpack,
  Crosshair,
  HeartPulse,
  Shield,
  Bomb,
  Package,
  Zap,
  Puzzle,
  Target,
} from 'lucide-react';
import type { Item } from '@/lib/types';
const icons = {
  weapon: Crosshair,
  augment: Backpack,
  shield: Shield,
  ammo: Package,
  medical: HeartPulse,
  grenade: Bomb,
  utility: Zap,
  attachment: Puzzle,
};
export function ItemArt({
  item,
  large = false,
  eager = false,
}: {
  item: Item;
  large?: boolean;
  eager?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const Icon = icons[item.category] ?? Target;
  return item.image && !failed ? (
    <img
      className={large ? 'item-image large' : 'item-image'}
      src={item.image}
      alt={item.name}
      loading={eager ? 'eager' : 'lazy'}
      onError={() => setFailed(true)}
    />
  ) : (
    <div className={`item-fallback ${large ? 'large' : ''}`} aria-label={item.name}>
      {item.category === 'weapon' ? (
        <svg viewBox="0 0 400 160" role="img" aria-label="Original weapon silhouette">
          <path
            d="m35 69 72-7 18-13h77l14 10h77v9h69v10h-68v13h-81l-14 11-20-1-12 35h-24l8-36-37-6-26 16-16-1 9-18-45-4z"
            fill="currentColor"
          />
          <path
            d="M129 46h60v5h-60zM211 57l8-22h13l-2 22M48 68v-9h12v9M150 77h40v8h-40z"
            fill="currentColor"
          />
          <path d="M112 70h74M220 74h60M140 91h40" stroke="#141b18" strokeWidth="3" />
        </svg>
      ) : (
        <Icon size={large ? 100 : 34} strokeWidth={1.2} />
      )}
    </div>
  );
}
