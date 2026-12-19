'use client';
import { useEffect, useState } from 'react';
import {
  Plus,
  X,
  Search,
  SlidersHorizontal,
  Dice5,
  Trash2,
  RotateCcw,
  Info,
  Download,
} from 'lucide-react';
import { generateCustom } from '@/lib/engine';
import { CATALOG, isRandomItemEligible } from '@/lib/catalog';
import { presetSchema, savedRecordsSchema } from '@/lib/validation';
import type { Category, Loadout, RandomizerPreset, PresetSlot, SavedRecord } from '@/lib/types';
import { useApp } from './app-provider';
import { Equipment } from './equipment';
import { SavePanel } from './save-panel';
import { KitReveal } from './kit-reveal';

const categories: Category[] = [
  'weapon',
  'augment',
  'shield',
  'ammo',
  'medical',
  'grenade',
  'utility',
  'attachment',
];
const categoryLabels: Record<Category, string> = {
  weapon: 'Weapons',
  augment: 'Augments',
  shield: 'Shields',
  ammo: 'Ammunition',
  medical: 'Medical',
  grenade: 'Grenades',
  utility: 'Utility',
  attachment: 'Attachments',
};
const bounded = (value: string) =>
  Number.isFinite(Number(value)) ? Math.max(1, Math.min(999, Math.floor(Number(value)))) : 1;
const excludedId = (id: string) => {
  const item = CATALOG.find((candidate) => candidate.id === id);
  return item ? !isRandomItemEligible(item) : /^hullcracker(?:-|$)/i.test(id);
};
function reviewedPreset(preset: RandomizerPreset): RandomizerPreset {
  return {
    slots: preset.slots.map((slot) => ({
      ...slot,
      pool: slot.pool.filter((id) => !excludedId(id)),
      ...(slot.fixedItemId && excludedId(slot.fixedItemId) ? { fixedItemId: undefined } : {}),
    })),
  };
}
function exportResult(result: Loadout) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' }),
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = 'arc-randoms-result.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function CustomWorkbench() {
  const { items, tone } = useApp();
  const eligibleItems = items.filter(isRandomItemEligible);
  const [category, setCategory] = useState<Category>('weapon');
  const [preset, setPreset] = useState<RandomizerPreset>({ slots: [] });
  const [result, setResult] = useState<Loadout | null>(null);
  const [revealing, setRevealing] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [hydrated, setHydrated] = useState(false);
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState<SavedRecord | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  useEffect(() => {
    const editingId = new URLSearchParams(window.location.search).get('edit');
    const abort = new AbortController();
    if (editingId) {
      setLoading(true);
      fetch('/api/saved?kind=preset', { signal: abort.signal })
        .then(async (response) => {
          const body = await response.json();
          if (!response.ok)
            throw new Error(body.error ?? 'Sign in to edit your saved randomizers.');
          const records = savedRecordsSchema.parse(body.records);
          const record = records.find((entry) => entry.id === editingId);
          if (!record) throw new Error('This randomizer was not found in your account.');
          setEditing(record);
          setPreset(reviewedPreset(record.data));
          setNotice(`Editing “${record.name}”.`);
        })
        .catch((error) => {
          if (!abort.signal.aborted)
            setError(error instanceof Error ? error.message : 'Unable to open this randomizer.');
        })
        .finally(() => {
          if (!abort.signal.aborted) {
            setLoading(false);
            setHydrated(true);
          }
        });
    } else {
      try {
        const draft = localStorage.getItem('arc-randomizer-draft');
        if (draft) {
          const parsed = presetSchema.safeParse(JSON.parse(draft));
          if (parsed.success) setPreset(reviewedPreset(parsed.data));
        }
      } catch {
        /* Browser storage is optional. Legacy exact-loadout drafts are ignored. */
      }
      setHydrated(true);
    }
    return () => abort.abort();
  }, []);
  useEffect(() => {
    if (hydrated)
      try {
        localStorage.setItem('arc-randomizer-draft', JSON.stringify(preset));
      } catch {
        /* Guest randomization works without browser storage. */
      }
  }, [preset, hydrated]);

  function addSlot(cat: Category) {
    const slot: PresetSlot = {
      id: crypto.randomUUID(),
      category: cat,
      pool: eligibleItems.filter((item) => item.category === cat).map((item) => item.id),
      min: cat === 'ammo' ? 40 : 1,
      max: cat === 'weapon' || cat === 'shield' || cat === 'augment' ? 1 : cat === 'ammo' ? 80 : 3,
      optional: false,
      ...(cat === 'weapon' ? { levelMin: 1, levelMax: 1, attachments: [] } : {}),
    };
    setPreset((current) => ({ slots: [...current.slots, slot].slice(0, 64) }));
    setExpanded(slot.id);
    setSearch('');
    setResult(null);
    setRevealing(false);
  }
  function patchSlot(id: string, patch: Partial<PresetSlot>) {
    setPreset((current) => ({
      slots: current.slots.map((slot) => (slot.id === id ? { ...slot, ...patch } : slot)),
    }));
    setResult(null);
    setRevealing(false);
    setError('');
  }
  function roll() {
    setError('');
    try {
      setResult(generateCustom(preset, items));
      setRevealing(!window.matchMedia('(prefers-reduced-motion: reduce)').matches);
      tone();
      setNotice('Your randomizer generated a new result.');
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : 'Unable to generate this randomizer. Check its pools and ranges.',
      );
    }
  }

  return (
    <div className="page-width custom-page">
      <div className="page-intro">
        <div className="eyebrow muted">YOUR RULES. YOUR RAID.</div>
        <h1>
          Custom Randomizers<span className="heading-dot">.</span>
        </h1>
        <p>Set the possibilities. Let chance choose your next raid.</p>
      </div>
      <div className="workbench-notice">
        <Info size={16} />
        <span>
          Choose eligible pools or fixed items, quantity and upgrade ranges, attachments, and
          optional slots. Save the rules to generate a new result whenever you want.
        </span>
      </div>
      {loading && <p role="status">Loading your randomizer…</p>}
      {error && (
        <div className="error-banner" role="alert">
          {error}
        </div>
      )}
      <span className="sr-only" role="status">
        {notice}
      </span>
      <div className="workbench-layout">
        <div className="workbench-editor">
          <section className="editor-panel">
            <div className="panel-heading">
              <h2>Randomizer slots</h2>
              <span>{preset.slots.length} configured</span>
              <button
                className="text-button"
                disabled={!preset.slots.length || loading}
                onClick={() => {
                  setPreset({ slots: [] });
                  setResult(null);
                  setRevealing(false);
                  setNotice('Randomizer cleared.');
                }}
              >
                <Trash2 size={14} />
                Clear
              </button>
            </div>
            <div className="add-slot-bar">
              <label htmlFor="slot-category">Add a slot</label>
              <select
                id="slot-category"
                value={category}
                onChange={(event) => setCategory(event.target.value as Category)}
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {categoryLabels[cat]}
                  </option>
                ))}
              </select>
              <button
                className="button button-small button-outline"
                disabled={preset.slots.length >= 64 || loading}
                onClick={() => addSlot(category)}
              >
                <Plus size={16} />
                Add
              </button>
            </div>
            {!preset.slots.length && (
              <div className="editor-empty">
                <SlidersHorizontal />
                <p>
                  Add a weapon slot, then choose its pool or fix a specific item. Add the other
                  categories your randomizer needs.
                </p>
                <button
                  className="button button-small button-outline"
                  disabled={loading}
                  onClick={() =>
                    (
                      [
                        'weapon',
                        'augment',
                        'shield',
                        'medical',
                        'ammo',
                        'grenade',
                        'utility',
                      ] as Category[]
                    ).forEach(addSlot)
                  }
                >
                  Start with a full kit
                </button>
              </div>
            )}
            {preset.slots.map((slot, index) => {
              const poolItems = eligibleItems.filter((item) => item.category === slot.category);
              const visibleItems = poolItems.filter((item) =>
                `${item.name} ${item.rarity}`.toLowerCase().includes(search.toLowerCase()),
              );
              return (
                <div className="preset-slot" key={slot.id}>
                  <div className="preset-slot-heading">
                    <button
                      className="slot-expand"
                      onClick={() => {
                        setExpanded(expanded === slot.id ? null : slot.id);
                        setSearch('');
                      }}
                      aria-expanded={expanded === slot.id}
                    >
                      <span className="slot-index">{String(index + 1).padStart(2, '0')}</span>
                      <strong>{categoryLabels[slot.category]}</strong>
                      <span>{slot.fixedItemId ? 'Fixed' : `${slot.pool.length} eligible`}</span>
                    </button>
                    <button
                      className="icon-button"
                      aria-label={`Remove ${slot.category} slot ${index + 1}`}
                      onClick={() => {
                        setPreset((current) => ({
                          slots: current.slots.filter((candidate) => candidate.id !== slot.id),
                        }));
                        setResult(null);
                        setRevealing(false);
                      }}
                    >
                      <X size={15} />
                    </button>
                  </div>
                  {expanded === slot.id && (
                    <div className="preset-slot-body">
                      <label className="field-label">
                        Selection
                        <select
                          value={slot.fixedItemId ?? ''}
                          onChange={(event) =>
                            patchSlot(slot.id, { fixedItemId: event.target.value || undefined })
                          }
                        >
                          <option value="">Random from eligible pool</option>
                          {poolItems.map((item) => (
                            <option key={item.id} value={item.id}>
                              Fixed: {item.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      {!slot.fixedItemId && (
                        <div className="pool-picker">
                          <div>
                            <span>Eligible pool</span>
                            <button
                              className="text-button"
                              onClick={() =>
                                patchSlot(slot.id, {
                                  pool:
                                    slot.pool.length === poolItems.length
                                      ? []
                                      : poolItems.map((item) => item.id),
                                })
                              }
                            >
                              {slot.pool.length === poolItems.length ? 'Clear all' : 'Select all'}
                            </button>
                          </div>
                          <label className="search-field">
                            <Search size={16} />
                            <input
                              placeholder="Search eligible items…"
                              aria-label={`Search ${categoryLabels[slot.category].toLowerCase()} pool`}
                              value={search}
                              onChange={(event) => setSearch(event.target.value)}
                            />
                          </label>
                          <div className="check-list">
                            {visibleItems.map((item) => (
                              <label key={item.id}>
                                <input
                                  type="checkbox"
                                  checked={slot.pool.includes(item.id)}
                                  onChange={(event) =>
                                    patchSlot(slot.id, {
                                      pool: event.target.checked
                                        ? [...slot.pool, item.id]
                                        : slot.pool.filter((id) => id !== item.id),
                                    })
                                  }
                                />
                                <span className={`rarity-${item.rarity}`}>
                                  <i className="rarity-square" />
                                  {item.name}
                                </span>
                              </label>
                            ))}
                            {!visibleItems.length && <p>No eligible items match.</p>}
                          </div>
                        </div>
                      )}
                      <div className="range-fields">
                        <label>
                          Min quantity
                          <input
                            type="number"
                            min="1"
                            max="999"
                            value={slot.min}
                            onChange={(event) =>
                              patchSlot(slot.id, { min: bounded(event.target.value) })
                            }
                          />
                        </label>
                        <label>
                          Max quantity
                          <input
                            type="number"
                            min="1"
                            max="999"
                            value={slot.max}
                            onChange={(event) =>
                              patchSlot(slot.id, { max: bounded(event.target.value) })
                            }
                          />
                        </label>
                      </div>
                      {slot.category === 'weapon' && (
                        <>
                          <div className="range-fields">
                            <label>
                              Min level
                              <select
                                value={slot.levelMin ?? 1}
                                onChange={(event) =>
                                  patchSlot(slot.id, { levelMin: Number(event.target.value) })
                                }
                              >
                                {[1, 2, 3, 4].map((level) => (
                                  <option key={level}>{level}</option>
                                ))}
                              </select>
                            </label>
                            <label>
                              Max level
                              <select
                                value={slot.levelMax ?? 1}
                                onChange={(event) =>
                                  patchSlot(slot.id, { levelMax: Number(event.target.value) })
                                }
                              >
                                {[1, 2, 3, 4].map((level) => (
                                  <option key={level}>{level}</option>
                                ))}
                              </select>
                            </label>
                          </div>
                          <details className="attachment-picker">
                            <summary>Fixed attachments ({slot.attachments?.length ?? 0})</summary>
                            <div className="check-list">
                              {eligibleItems
                                .filter((item) => item.category === 'attachment')
                                .map((item) => (
                                  <label key={item.id}>
                                    <input
                                      type="checkbox"
                                      checked={slot.attachments?.includes(item.id) ?? false}
                                      onChange={(event) =>
                                        patchSlot(slot.id, {
                                          attachments: event.target.checked
                                            ? [...(slot.attachments ?? []), item.id]
                                            : (slot.attachments ?? []).filter(
                                                (id) => id !== item.id,
                                              ),
                                        })
                                      }
                                    />
                                    {item.name}
                                  </label>
                                ))}
                            </div>
                          </details>
                        </>
                      )}
                      <label className="optional-field">
                        <input
                          type="checkbox"
                          checked={slot.optional}
                          onChange={(event) =>
                            patchSlot(slot.id, { optional: event.target.checked })
                          }
                        />
                        Optional slot <span>50% chance to include</span>
                      </label>
                    </div>
                  )}
                </div>
              );
            })}
          </section>
          <button
            className="button button-primary generate-custom"
            disabled={!preset.slots.length || loading || revealing}
            onClick={roll}
          >
            <Dice5 size={19} />
            {revealing ? 'Revealing your result…' : 'Generate result'}
          </button>
          <SavePanel
            key={editing?.id ?? 'new-preset'}
            data={preset}
            initialId={editing?.id}
            initialName={editing?.name ?? 'My custom randomizer'}
          />
        </div>
        <div className="workbench-preview">
          <div className="preview-heading">
            <span className="eyebrow muted">RANDOMIZER RESULT</span>
            {result && !revealing && (
              <button className="text-button" onClick={roll}>
                <RotateCcw size={14} />
                Reroll
              </button>
            )}
          </div>
          {result && revealing ? (
            <KitReveal
              key={result.generatedAt}
              loadout={result}
              onComplete={() => setRevealing(false)}
            />
          ) : result ? (
            <>
              <Equipment loadout={result} scanning />
              <button className="text-button export-button" onClick={() => exportResult(result)}>
                <Download size={14} />
                Export result JSON
              </button>
            </>
          ) : (
            <div className="preview-empty">
              <Dice5 size={42} strokeWidth={1} />
              <h3>A little controlled chaos.</h3>
              <p>Configure your slots, then generate a result to see your randomizer in action.</p>
            </div>
          )}
          <p className="preview-note">
            Compatibility and capacity warnings help you review each result. Quantities are totals;
            stack limits determine inventory slots. Players equip generated results manually.
          </p>
        </div>
      </div>
    </div>
  );
}
