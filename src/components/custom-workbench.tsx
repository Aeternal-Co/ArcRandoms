'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, X, Search, SlidersHorizontal, Dice5, Trash2, Info } from 'lucide-react';
import { isRandomItemEligible } from '@/lib/catalog';
import { presetSchema, savedRecordsSchema, validateCatalogReferences } from '@/lib/validation';
import { CUSTOM_RANDOMIZER_DRAFT_KEY, reviewedPreset } from '@/lib/custom-randomizer';
import { canEquipAttachment } from '@/lib/weapon-attachments';
import type { Category, RandomizerPreset, PresetSlot, SavedRecord } from '@/lib/types';
import { useApp } from './app-provider';
import { SavePanel } from './save-panel';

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

export function CustomWorkbench({ editId }: { editId?: string }) {
  const {
    items,
    catalogLoading,
    customRandomizer,
    setCustomRandomizer,
    customEditorRequest,
    prepareRoll,
  } = useApp();
  const router = useRouter();
  const eligibleItems = items.filter(isRandomItemEligible);
  const [category, setCategory] = useState<Category>('weapon');
  const [preset, setPreset] = useState<RandomizerPreset>({ slots: [] });
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [hydrated, setHydrated] = useState(false);
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState<Pick<SavedRecord, 'id' | 'name'> | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  useEffect(() => {
    const editingId = editId;
    const abort = new AbortController();
    setHydrated(false);
    setLoading(false);
    setError('');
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
      if (customRandomizer) {
        setPreset(reviewedPreset(customRandomizer.data));
        if (customRandomizer.savedId)
          setEditing({ id: customRandomizer.savedId, name: customRandomizer.name });
        setHydrated(true);
        return () => abort.abort();
      }
      try {
        const draft = localStorage.getItem(CUSTOM_RANDOMIZER_DRAFT_KEY);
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
  }, [editId, customEditorRequest]);
  useEffect(() => {
    if (hydrated) {
      setCustomRandomizer({
        data: preset,
        name: editing?.name ?? 'Custom Randomizer',
        savedId: editing?.id,
      });
      try {
        localStorage.setItem(CUSTOM_RANDOMIZER_DRAFT_KEY, JSON.stringify(preset));
      } catch {
        /* Guest randomization works without browser storage. */
      }
    }
  }, [preset, hydrated, editing?.id, editing?.name, setCustomRandomizer]);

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
  }
  function patchSlot(id: string, patch: Partial<PresetSlot>) {
    setPreset((current) => ({
      slots: current.slots.map((slot) => (slot.id === id ? { ...slot, ...patch } : slot)),
    }));
    setError('');
  }
  function createRandomizer() {
    setError('');
    try {
      const data = presetSchema.parse(preset);
      validateCatalogReferences('preset', data, items);
      setCustomRandomizer({
        data,
        name: editing?.name ?? 'Custom Randomizer',
        savedId: editing?.id,
      });
      prepareRoll('/custom/roll');
      router.push('/custom/roll');
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : 'Unable to create this randomizer. Check its pools and ranges.',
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
      <div className="workbench-layout custom-editor-layout">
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
              const weaponIds = slot.fixedItemId ? [slot.fixedItemId] : slot.pool;
              const weapons = poolItems.filter((item) => weaponIds.includes(item.id));
              const compatibleAttachments = eligibleItems.filter(
                (item) =>
                  item.category === 'attachment' &&
                  weapons.some((weapon) => canEquipAttachment(weapon, item)),
              );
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
                            <summary>
                              Fixed attachments (
                              {
                                compatibleAttachments.filter((item) =>
                                  slot.attachments?.includes(item.id),
                                ).length
                              }
                              )
                            </summary>
                            <p className="field-help">
                              Attachments apply only to compatible weapons, with one per slot. The
                              first compatible selection for each slot is used.
                            </p>
                            <div className="check-list">
                              {compatibleAttachments.map((item) => (
                                <label key={item.id}>
                                  <input
                                    type="checkbox"
                                    checked={slot.attachments?.includes(item.id) ?? false}
                                    onChange={(event) =>
                                      patchSlot(slot.id, {
                                        attachments: event.target.checked
                                          ? [...(slot.attachments ?? []), item.id]
                                          : (slot.attachments ?? []).filter((id) => id !== item.id),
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
            disabled={!preset.slots.length || loading || !hydrated || catalogLoading}
            onClick={createRandomizer}
          >
            <Dice5 size={19} />
            Create randomizer
          </button>
          {hydrated && !loading && (
            <SavePanel
              data={preset}
              initialId={editing?.id}
              initialName={editing?.name ?? 'My custom randomizer'}
              onSaved={(id, name) => setEditing({ id, name })}
            />
          )}
        </div>
      </div>
    </div>
  );
}
