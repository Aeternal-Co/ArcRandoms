'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Dice5, RotateCcw, Check, Download, Crosshair } from 'lucide-react';
import { generatePaidKit } from '@/lib/engine';
import type { KitTier, Loadout } from '@/lib/types';
import { useApp } from './app-provider';
import { Equipment } from './equipment';
import { KitReveal } from './kit-reveal';

const kitDetails = {
  green: [
    '3 Bandages',
    '2 Shield Rechargers',
    '1 additional medical item',
    '1 utility item (Adrenaline Shots: 2–4)',
    '1 grenade (Light Impact Grenades: 3–5)',
    '1 stack of matching ammo',
    'Common attachments or empty slots',
  ],
  blue: [
    '2 Herbal Bandages',
    '3 Bandages',
    '4 Shield Rechargers',
    '1–2 additional medical items',
    '1–2 utility items',
    '1–2 grenades',
    '2 stacks of matching ammo',
    'Common or uncommon attachments',
  ],
  pink: [
    '3–5 Herbal Bandages',
    '5 Bandages',
    '5 Shield Rechargers',
    '1–3 additional medical items (Vita Shot: 1)',
    '1–3 utility items',
    '1–3 grenades',
    '3 stacks of matching ammo',
    'Attachments up to rare; rare is very uncommon',
  ],
};

export function KitRoller({ tier }: { tier: KitTier }) {
  const { items, kits } = useApp();
  const [result, setResult] = useState<Loadout | null>(null);
  const [revealing, setRevealing] = useState(false);
  const [error, setError] = useState('');
  const [rollCount, setRollCount] = useState(0);
  const revealRef = useRef<HTMLDivElement>(null);
  const title = `${tier[0].toUpperCase() + tier.slice(1)} Kit`;
  useEffect(() => {
    if (result && !revealing) revealRef.current?.focus({ preventScroll: true });
  }, [result, revealing]);
  function roll() {
    setError('');
    try {
      const generated = generatePaidKit(tier, items, kits);
      setResult(generated);
      setRollCount((count) => count + 1);
      setRevealing(!window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate this kit.');
    }
  }
  function exportKit() {
    if (!result) return;
    const url = URL.createObjectURL(
      new Blob([JSON.stringify({ name: title, data: result }, null, 2)], {
        type: 'application/json',
      }),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = `arc-randoms-${tier}-kit.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <div className={`page-width kit-page tier-${tier}`}>
      <div className="breadcrumb">
        <Link href="/">Home</Link>
        <span>/</span>
        <span>{title}</span>
      </div>
      <div className="kit-page-heading">
        <div>
          <h1>
            {title}
            <span className="heading-dot">.</span>
          </h1>
          <p>{kits[tier].description}</p>
        </div>
        <div className="tier-switch" aria-label="Choose kit tier">
          {(['green', 'blue', 'pink'] as KitTier[]).map((t) => (
            <Link
              key={t}
              href={`/kits/${t}`}
              className={`tier-${t} ${tier === t ? 'selected' : ''}`}
              aria-current={tier === t ? 'page' : undefined}
            >
              <span className="rarity-square" />
              {t}
            </Link>
          ))}
        </div>
      </div>
      <div className="roll-layout">
        <div className="roll-main">
          {revealing && result ? (
            <KitReveal key={rollCount} loadout={result} onComplete={() => setRevealing(false)} />
          ) : result ? (
            <div
              ref={revealRef}
              tabIndex={-1}
              className="reveal-result"
              aria-label="Your complete kit is ready"
            >
              <div className="result-overline">
                <Check size={15} />
                <span>KIT READY</span>
                <span>ROLL {String(rollCount).padStart(2, '0')}</span>
              </div>
              <Equipment loadout={result} scanning />
              <button className="text-button kit-export" onClick={exportKit}>
                <Download size={15} />
                Export kit JSON
              </button>
            </div>
          ) : (
            <section className="roll-empty">
              <div className="roll-crosshair">
                <Crosshair size={64} strokeWidth={0.8} />
              </div>
              <h2>Roll a {tier} kit</h2>
              <p>
                Three-second rolls start 0.3 seconds apart. Ammo, default supplies and attachments
                are added automatically.
              </p>
            </section>
          )}
          {error && (
            <div className="error-banner" role="alert">
              {error}
            </div>
          )}
          <button className="button roll-button" disabled={revealing} onClick={roll}>
            {revealing ? (
              <>
                <span className="spinner" />
                Revealing kit…
              </>
            ) : result ? (
              <>
                <RotateCcw size={20} />
                Reroll the entire kit
              </>
            ) : (
              <>
                <Dice5 size={22} />
                Roll a {tier} kit
              </>
            )}
          </button>
        </div>
        <aside className="kit-sidebar">
          <div className="sidebar-block">
            <h3>Kit contents</h3>
            <ul className="kit-includes">
              <li>
                <Check />1 level-one {tier} weapon
              </li>
              <li>
                <Check />
                {tier[0].toUpperCase() + tier.slice(1)} augment
              </li>
              <li>
                <Check />
                Compatible {tier === 'green'
                  ? 'light'
                  : tier === 'pink'
                    ? 'medium or heavy'
                    : ''}{' '}
                shield
              </li>
              {kitDetails[tier].map((text) => (
                <li key={text}>
                  <Check />
                  {text}
                </li>
              ))}
            </ul>
          </div>
          <div className="sidebar-block sidebar-note">
            <p>Reroll replaces the entire kit.</p>
            <Link href="/custom">Create a custom randomizer</Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
