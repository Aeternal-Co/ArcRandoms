'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, Download, RotateCcw } from 'lucide-react';
import { generateCustom } from '@/lib/engine';
import { CUSTOM_RANDOMIZER_DRAFT_KEY, reviewedPreset } from '@/lib/custom-randomizer';
import { presetSchema, recordIdSchema, savedRecordsSchema } from '@/lib/validation';
import { useAutoRoll } from '@/lib/use-auto-roll';
import type { CustomRandomizerDraft, Loadout } from '@/lib/types';
import { useApp } from './app-provider';
import { Equipment } from './equipment';
import { KitReveal } from './kit-reveal';

export function CustomRoller({ savedId }: { savedId?: string }) {
  const { items, catalogLoading, customRandomizer, editCustomRandomizer, unlockAudio } = useApp();
  const router = useRouter();
  const draft = savedId === undefined ? customRandomizer : null;
  const [loaded, setLoaded] = useState<{
    session: CustomRandomizerDraft;
    source: CustomRandomizerDraft | null;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [setupError, setSetupError] = useState('');
  const [result, setResult] = useState<Loadout | null>(null);
  const [revealing, setRevealing] = useState(false);
  const [error, setError] = useState('');
  const [rollCount, setRollCount] = useState(0);
  const resultRef = useRef<HTMLDivElement>(null);
  const session = loaded?.session;
  const ready = !loading && !!session && (savedId !== undefined || loaded?.source === draft);
  const href =
    savedId === undefined ? '/custom/roll' : `/custom/roll?id=${encodeURIComponent(savedId)}`;

  useEffect(() => {
    const abort = new AbortController();
    setLoading(true);
    setSetupError('');
    async function restore() {
      try {
        let restored: CustomRandomizerDraft;
        if (savedId !== undefined) {
          if (!recordIdSchema.safeParse(savedId).success)
            throw new Error('This randomizer link is invalid.');
          const response = await fetch('/api/saved?kind=preset', { signal: abort.signal });
          if (!response.ok)
            throw new Error(
              response.status === 401
                ? 'Sign in to use this saved randomizer.'
                : 'Unable to load your saved randomizer. Please try again.',
            );
          const body = await response.json();
          const records = savedRecordsSchema.safeParse(body.records);
          if (!records.success)
            throw new Error('Unable to read your saved randomizers. Please try again.');
          const record = records.data.find((entry) => entry.id === savedId);
          if (!record) throw new Error('This randomizer is unavailable in your account.');
          restored = { data: record.data, name: record.name, savedId: record.id };
        } else if (draft) restored = draft;
        else {
          let stored: string | null = null;
          try {
            stored = localStorage.getItem(CUSTOM_RANDOMIZER_DRAFT_KEY);
          } catch {
            /* An in-memory draft works without storage. */
          }
          if (!stored)
            throw new Error('Create a custom randomizer before opening its rolling page.');
          const parsed = presetSchema.safeParse(JSON.parse(stored));
          if (!parsed.success)
            throw new Error(
              'Your randomizer draft could not be read. Return to setup to create one.',
            );
          restored = { data: parsed.data, name: 'Custom Randomizer' };
        }
        const parsed = presetSchema.safeParse(restored.data);
        if (!parsed.success || !parsed.data.slots.length)
          throw new Error('Add at least one slot to your custom randomizer.');
        if (!abort.signal.aborted)
          setLoaded({ session: { ...restored, data: reviewedPreset(parsed.data) }, source: draft });
      } catch (failure) {
        if (!abort.signal.aborted)
          setSetupError(
            failure instanceof SyntaxError
              ? 'Your randomizer draft could not be read. Return to setup to create one.'
              : failure instanceof Error
                ? failure.message
                : 'Unable to open this randomizer.',
          );
      } finally {
        if (!abort.signal.aborted) setLoading(false);
      }
    }
    void restore();
    return () => abort.abort();
  }, [savedId, draft, loadAttempt]);

  const roll = useCallback(
    (userInitiated = true) => {
      if (!session) return;
      setError('');
      try {
        const generated = generateCustom(session.data, items);
        if (userInitiated) unlockAudio();
        setResult(generated);
        setRollCount((count) => count + 1);
        setRevealing(true);
      } catch (failure) {
        setError(failure instanceof Error ? failure.message : 'Unable to roll this randomizer.');
      }
    },
    [session, items, unlockAudio],
  );
  const autoRoll = useCallback(() => roll(false), [roll]);
  useAutoRoll(href, autoRoll, ready && !setupError);

  useEffect(() => {
    if (result && !revealing) resultRef.current?.focus({ preventScroll: true });
  }, [result, revealing]);

  function edit() {
    if (session) editCustomRandomizer(session);
    router.push('/custom');
  }
  function exportResult() {
    if (!result) return;
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' }),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = 'arc-randoms-result.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <div className="page-width custom-roll-page">
      <div className="custom-roll-toolbar">
        <button className="text-button" onClick={edit}>
          <ArrowLeft size={16} />
          Edit randomizer
        </button>
        <Link className="text-button" href="/my-randomizers">
          My Randomizers
        </Link>
      </div>
      <div className="custom-roll-heading">
        <h1>
          {session?.name ?? 'Custom Randomizer'}
          <span className="heading-dot">.</span>
        </h1>
        {session && <span>{session.data.slots.length} configured slots</span>}
      </div>
      <div className="roll-layout">
        <div className="custom-roll-stage roll-main">
          {setupError ? (
            <div className="error-banner" role="alert">
              <p>{setupError}</p>
              <Link href="/custom" className="text-button">
                Create a randomizer
              </Link>
              {savedId !== undefined && (
                <button
                  className="text-button"
                  onClick={() => setLoadAttempt((count) => count + 1)}
                >
                  Try again
                </button>
              )}
            </div>
          ) : !ready || catalogLoading ? (
            <section className="roll-empty" role="status">
              <h2>Preparing your randomizer…</h2>
              <p>{loading ? 'Loading your rules…' : 'Loading item pools…'}</p>
            </section>
          ) : revealing && result ? (
            <KitReveal key={rollCount} loadout={result} onComplete={() => setRevealing(false)} />
          ) : result ? (
            <div
              ref={resultRef}
              tabIndex={-1}
              className="reveal-result"
              aria-label="Your custom randomizer result is ready"
            >
              <div className="result-overline">
                <Check size={15} />
                <span>RANDOMIZER RESULT</span>
                <span>ROLL {String(rollCount).padStart(2, '0')}</span>
              </div>
              <Equipment key={rollCount} loadout={result} scanning />
              <button className="text-button kit-export" onClick={exportResult}>
                <Download size={15} />
                Export result JSON
              </button>
            </div>
          ) : null}
          {error && (
            <div className="error-banner" role="alert">
              {error}
            </div>
          )}
          {ready && !setupError && !revealing && (result || error) && (
            <button className="button button-primary roll-button" onClick={() => roll()}>
              <RotateCcw size={20} />
              {error ? 'Try again' : 'Reroll the entire randomizer'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
