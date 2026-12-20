'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Crosshair, Download, RotateCcw } from 'lucide-react';
import { generateTrueRandomizer } from '@/lib/true-randomizer';
import { useAutoRoll } from '@/lib/use-auto-roll';
import type { Loadout } from '@/lib/types';
import { useApp } from './app-provider';
import { Equipment } from './equipment';
import { KitReveal } from './kit-reveal';
import { SpinSettings } from './spin-settings';

const contents = [
  '1–2 weapons from all supported weapon rarities',
  'Random weapon levels 1–4',
  'Random compatible attachments',
  'Compatible augment and shield',
  '1–5 Herbal Bandages by default',
  '3–5 Bandages by default',
  '3–5 Shield Rechargers by default',
  '1 extra medical roll',
  '2 grenade rolls',
  '2 utility rolls, including mines',
  'Matching ammunition',
];

export function TrueRandomizer() {
  const { items, catalogLoading, unlockAudio, skipSpins } = useApp();
  const [result, setResult] = useState<Loadout | null>(null);
  const [revealing, setRevealing] = useState(false);
  const [error, setError] = useState('');
  const [rollCount, setRollCount] = useState(0);
  const resultRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (result && !revealing) resultRef.current?.focus({ preventScroll: true });
  }, [result, revealing]);

  const roll = useCallback(
    (userInitiated = true) => {
      setError('');
      try {
        const generated = generateTrueRandomizer(items);
        if (userInitiated) unlockAudio();
        setResult(generated);
        setRollCount((count) => count + 1);
        setRevealing(!skipSpins);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to generate a complete loadout.');
      }
    },
    [items, unlockAudio, skipSpins],
  );
  const autoRoll = useCallback(() => roll(false), [roll]);
  useAutoRoll('/true-randomizer', autoRoll);

  function exportResult() {
    if (!result) return;
    const url = URL.createObjectURL(
      new Blob([JSON.stringify({ name: 'True Randomizer', data: result }, null, 2)], {
        type: 'application/json',
      }),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = 'arc-randoms-true-randomizer.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <div className="page-width kit-page true-randomizer-page">
      <div className="breadcrumb">
        <Link href="/">Home</Link>
        <span>/</span>
        <span>True Randomizer</span>
      </div>
      <div className="kit-page-heading">
        <div>
          <h1>
            True Randomizer<span className="heading-dot">.</span>
          </h1>
          <p>All weapon rarities, random levels and attachments, and complete combat supplies.</p>
        </div>
      </div>
      <SpinSettings />
      <div className="roll-layout">
        <div className="roll-main">
          {revealing && result ? (
            <KitReveal key={rollCount} loadout={result} onComplete={() => setRevealing(false)} />
          ) : result ? (
            <div
              ref={resultRef}
              tabIndex={-1}
              className="reveal-result"
              aria-label="Your true randomizer loadout is ready"
            >
              <div className="result-overline">
                <Check size={15} />
                <span>LOADOUT READY</span>
                <span>ROLL {String(rollCount).padStart(2, '0')}</span>
              </div>
              <Equipment key={rollCount} loadout={result} scanning />
              <button className="text-button kit-export" onClick={exportResult}>
                <Download size={15} />
                Export result JSON
              </button>
            </div>
          ) : !error ? (
            <section className="roll-empty" role="status">
              <div className="roll-crosshair">
                <Crosshair size={64} strokeWidth={0.8} />
              </div>
              <h2>Preparing your loadout…</h2>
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
              {error ? 'Try again' : 'Reroll the entire loadout'}
            </button>
          )}
        </div>
        <aside className="kit-sidebar">
          <div className="sidebar-block">
            <h3>Loadout contents</h3>
            <ul className="kit-includes">
              {contents.map((text) => (
                <li key={text}>
                  <Check />
                  {text}
                </li>
              ))}
            </ul>
          </div>
          <div className="sidebar-block sidebar-note">
            <p>Every roll replaces the entire loadout.</p>
            <Link href="/custom">Create a custom randomizer</Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
