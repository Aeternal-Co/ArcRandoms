'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { RotateCcw, Check, Download, Crosshair } from 'lucide-react';
import { generatePaidKit } from '@/lib/engine';
import type { KitTier, Loadout } from '@/lib/types';
import { useApp } from './app-provider';
import { Equipment } from './equipment';
import { KitReveal } from './kit-reveal';
import { CoinAmount } from './coin-amount';
import { KIT_PRESENTATION } from '@/lib/kit-presentation';
import { useAutoRoll } from '@/lib/use-auto-roll';
import { RollLink } from './roll-link';
import { SpinSettings } from './spin-settings';

const kitDetails = {
  green: [
    '3 Bandages',
    '2 Shield Rechargers',
    '1 additional medical item',
    '1 utility item',
    '1 grenade',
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
    '1 bonus random item roll',
    '2 stacks of matching ammo',
    'Common or uncommon attachments',
  ],
  pink: [
    '3–5 Herbal Bandages',
    '5 Bandages',
    '5 Shield Rechargers',
    '1–3 additional medical items',
    '1–3 utility items',
    '1–3 grenades',
    '2 bonus random item rolls',
    '3 stacks of matching ammo',
    'Attachments up to rare',
  ],
};

export function KitRoller({ tier }: { tier: KitTier }) {
  const { items, kits, catalogLoading, unlockAudio, skipSpins } = useApp();
  const [result, setResult] = useState<Loadout | null>(null);
  const [revealing, setRevealing] = useState(false);
  const [error, setError] = useState('');
  const [rollCount, setRollCount] = useState(0);
  const revealRef = useRef<HTMLDivElement>(null);
  const presentation = KIT_PRESENTATION[tier];
  const title = `${presentation.name} Kit`;
  useEffect(() => {
    if (result && !revealing) revealRef.current?.focus({ preventScroll: true });
  }, [result, revealing]);
  const roll = useCallback(
    (userInitiated = true) => {
      setError('');
      try {
        const generated = generatePaidKit(tier, items, kits);
        if (userInitiated) unlockAudio();
        setResult(generated);
        setRollCount((count) => count + 1);
        setRevealing(!skipSpins);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to generate this kit.');
      }
    },
    [items, kits, tier, unlockAudio, skipSpins],
  );
  const autoRoll = useCallback(() => roll(false), [roll]);
  useAutoRoll(`/kits/${tier}`, autoRoll);
  function exportKit() {
    if (!result) return;
    const url = URL.createObjectURL(
      new Blob([JSON.stringify({ name: title, data: result }, null, 2)], {
        type: 'application/json',
      }),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = `arc-randoms-${presentation.name.toLowerCase()}-kit.json`;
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
          <div className="kit-title-row">
            <h1>
              {title}
              <span className="heading-dot">.</span>
            </h1>
            <div className="kit-price">
              <CoinAmount amount={presentation.price} />
            </div>
          </div>
          <p>{kits[tier].description}</p>
        </div>
        <div className="tier-switch" aria-label="Choose kit tier">
          {(['green', 'blue', 'pink'] as KitTier[]).map((t) => (
            <RollLink
              key={t}
              href={`/kits/${t}`}
              className={`tier-${t} ${tier === t ? 'selected' : ''}`}
              aria-current={tier === t ? 'page' : undefined}
            >
              <span className="rarity-square" />
              {KIT_PRESENTATION[t].name}
            </RollLink>
          ))}
        </div>
      </div>
      <SpinSettings />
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
              <Equipment key={rollCount} loadout={result} scanning />
              <button className="text-button kit-export" onClick={exportKit}>
                <Download size={15} />
                Export kit JSON
              </button>
            </div>
          ) : !error ? (
            <section className="roll-empty" role="status">
              <div className="roll-crosshair">
                <Crosshair size={64} strokeWidth={0.8} />
              </div>
              <h2>Preparing your kit…</h2>
              <p>{catalogLoading ? 'Loading item pools…' : 'Starting the roll…'}</p>
            </section>
          ) : null}
          {error && (
            <div className="error-banner" role="alert">
              {error}
            </div>
          )}
          {!revealing && (result || error) && (
            <button className="button roll-button" onClick={() => roll()}>
              <RotateCcw size={20} />
              {error ? 'Try again' : 'Reroll the entire kit'}
            </button>
          )}
        </div>
        <aside className="kit-sidebar">
          <div className="sidebar-block">
            <h3>Kit contents</h3>
            <ul className="kit-includes">
              <li>
                <Check />1 level-one weapon
                {` of ${presentation.name.toLowerCase()} rarity`}
              </li>
              <li>
                <Check />
                {presentation.name} augment
              </li>
              <li>
                <Check />
                {`Compatible ${tier === 'green' ? 'light ' : ''}shield`}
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
