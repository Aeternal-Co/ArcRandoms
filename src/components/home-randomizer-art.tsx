import Image from 'next/image';
import { Cog, Wrench } from 'lucide-react';
import { CATALOG } from '@/lib/catalog';

type Placement = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  weapon?: boolean;
};

const arrangements: Record<'true' | 'custom', Placement[]> = {
  true: [
    { id: 'tempest', x: 0, y: 1, width: 65, height: 32, weapon: true },
    { id: 'venator', x: 0, y: 34, width: 65, height: 32, weapon: true },
    { id: 'vulcano', x: 0, y: 67, width: 65, height: 32, weapon: true },
    { id: 'looting-mk1', x: 64, y: 6, width: 16, height: 26 },
    { id: 'combat-mk2', x: 81, y: 6, width: 16, height: 26 },
    { id: 'tactical-mk3-defensive', x: 64, y: 37, width: 16, height: 26 },
    { id: 'snap-hook', x: 81, y: 37, width: 16, height: 26 },
    { id: 'jolt-mine', x: 64, y: 68, width: 16, height: 26 },
    { id: 'smoke-grenade', x: 81, y: 68, width: 16, height: 26 },
  ],
  custom: [
    { id: 'venator', x: 4, y: 28, width: 71, height: 43, weapon: true },
    { id: 'silencer-ii', x: 7, y: 2, width: 23, height: 26 },
    { id: 'stable-stock-ii', x: 40, y: 2, width: 23, height: 26 },
    { id: 'combat-mk2', x: 77, y: 9, width: 19, height: 28 },
    { id: 'angled-grip-ii', x: 7, y: 72, width: 23, height: 26 },
    { id: 'extended-medium-mag-ii', x: 40, y: 72, width: 23, height: 26 },
    { id: 'zipline', x: 77, y: 65, width: 19, height: 28 },
  ],
};

/** Compose the same unmodified game item files used by kit thumbnails. */
export function HomeRandomizerArt({ variant }: { variant: 'true' | 'custom' }) {
  return (
    <div className={`home-randomizer-collage collage-${variant}`}>
      {arrangements[variant].map(({ id, x, y, width, height, weapon }) => {
        const item = CATALOG.find((entry) => entry.id === id);
        if (!item?.image) return null;
        return (
          <span
            key={id}
            className={`home-collage-item${weapon ? ' collage-weapon' : ''}`}
            style={{ left: `${x}%`, top: `${y}%`, width: `${width}%`, height: `${height}%` }}
          >
            <Image
              src={item.image}
              alt=""
              width={512}
              height={512}
              sizes={
                weapon
                  ? '(max-width: 760px) 65vw, (max-width: 1400px) 30vw, 430px'
                  : '(max-width: 760px) 23vw, (max-width: 1400px) 11vw, 150px'
              }
            />
          </span>
        );
      })}
      {variant === 'custom' && (
        <span className="home-custom-tools" aria-hidden="true">
          <Cog className="tool-gear" strokeWidth={1.4} />
          <Wrench className="tool-wrench" strokeWidth={1.8} />
        </span>
      )}
    </div>
  );
}
