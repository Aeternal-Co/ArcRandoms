'use client';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Minus } from 'lucide-react';
import { useApp } from './app-provider';
import { ItemArt } from './item-art';
import type { Loadout } from '@/lib/types';
import {
  CASE_CARD_GAP,
  CASE_CARD_WIDTH,
  CASE_HOLD_MS,
  CASE_SPIN_MS,
  CASE_STAGGER_MS,
  CASE_WINNER_INDEX,
  createRevealStrip,
  getVisibleReveals,
  revealQuantity,
} from '@/lib/reveal';

export function KitReveal({ loadout, onComplete }: { loadout: Loadout; onComplete: () => void }) {
  const { items, spinAudio, landedAudio } = useApp();
  const [catalog] = useState(items);
  const [landedCount, setLandedCount] = useState(0);
  const latest = useRef({ landedAudio, onComplete });
  useEffect(() => {
    latest.current = { landedAudio, onComplete };
  }, [landedAudio, onComplete]);
  const selections = getVisibleReveals(loadout, catalog);
  const total = selections.length;
  useEffect(() => {
    if (!total) {
      latest.current.onComplete();
      return;
    }
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const finish = () => latest.current.onComplete();
    if (media.matches) {
      finish();
      return;
    }
    media.addEventListener('change', finish);
    const stopSound = spinAudio(total);
    const timers = Array.from({ length: total }, (_, index) =>
      setTimeout(
        () => {
          setLandedCount(index + 1);
          latest.current.landedAudio(
            catalog.find((item) => item.id === selections[index].itemId)?.rarity,
          );
        },
        CASE_SPIN_MS + index * CASE_STAGGER_MS,
      ),
    );
    timers.push(setTimeout(finish, CASE_SPIN_MS + (total - 1) * CASE_STAGGER_MS + CASE_HOLD_MS));
    return () => {
      timers.forEach(clearTimeout);
      stopSound();
      media.removeEventListener('change', finish);
    };
  }, [total, spinAudio]);
  if (!total) return null;
  const style = {
    '--case-duration': `${CASE_SPIN_MS}ms`,
    '--case-start': `${-CASE_CARD_WIDTH / 2}px`,
    '--case-end': `${-(CASE_WINNER_INDEX * (CASE_CARD_WIDTH + CASE_CARD_GAP) + CASE_CARD_WIDTH / 2)}px`,
  } as CSSProperties;
  return (
    <section className="parallel-reveal" aria-label="Kit reveal" data-roll-count={total}>
      <div className="parallel-reveal-heading">
        <h2>Rolling your kit</h2>
        <p role="status" aria-live="polite">
          {landedCount === total
            ? 'All items selected.'
            : `${landedCount} of ${total} items selected`}
        </p>
      </div>
      <div className="parallel-wheel-grid">
        {selections.map((selection, index) => {
          const selectedItem = catalog.find((item) => item.id === selection.itemId);
          return (
            <section
              key={selection.id}
              className="parallel-wheel"
              aria-label={`${selection.label} roll`}
              data-selection-id={selection.id}
            >
              <h3>{selection.label}</h3>
              <div className="wheel-window case-window" aria-hidden="true">
                <span className="wheel-pointer" />
                <div
                  className="wheel-strip case-strip"
                  style={
                    {
                      ...style,
                      '--case-delay': `${index * CASE_STAGGER_MS}ms`,
                    } as CSSProperties
                  }
                >
                  {createRevealStrip(selection, catalog, index).map(({ item, winner }, card) => (
                    <div
                      key={card}
                      data-winner={winner ? 'true' : undefined}
                      className={`wheel-card rarity-${item?.rarity ?? 'common'}`}
                    >
                      {item ? (
                        <ItemArt item={item} eager />
                      ) : (
                        <div className="item-fallback">
                          <Minus size={28} />
                        </div>
                      )}
                      <span>{item?.name ?? 'Empty slot'}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div
                className={`landed-selection ${index < landedCount ? 'visible' : ''}`}
                aria-hidden={index >= landedCount}
              >
                <span>
                  {selectedItem?.name ?? 'Empty slot'}{' '}
                  <small>{revealQuantity(selection, selectedItem)}</small>
                </span>
              </div>
            </section>
          );
        })}
      </div>
      <button className="button button-small button-outline skip-reveal" onClick={onComplete}>
        Skip reveal
      </button>
    </section>
  );
}
