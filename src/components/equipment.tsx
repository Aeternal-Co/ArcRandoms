'use client';
import { useEffect, type CSSProperties } from 'react';
import { Backpack, Shield, Weight, AlertTriangle, Crosshair, Puzzle } from 'lucide-react';
import { analyzeLoadout } from '@/lib/engine';
import type { Item, Loadout, LoadoutEntry } from '@/lib/types';
import { useApp } from './app-provider';
import { ItemArt } from './item-art';
import { discoveryDelay, DISCOVERY_SCAN_MS } from '@/lib/reveal';
import { KIT_PRESENTATION } from '@/lib/kit-presentation';
import { CoinAmount } from './coin-amount';

type Equipped = { entry: LoadoutEntry; item: Item };

function WeaponSlot({
  weapon,
  items,
  secondary = false,
  discovery,
}: {
  weapon?: Equipped;
  items: Item[];
  secondary?: boolean;
  discovery: { 'data-discovery'?: boolean; style?: CSSProperties };
}) {
  return (
    <div
      className={`weapon-slot ${secondary ? 'extra-weapon ' : ''}rarity-${weapon?.item.rarity ?? 'common'}`}
      {...discovery}
    >
      <div className="slot-label">
        {secondary ? 'SECONDARY WEAPON' : 'PRIMARY WEAPON'} <span>{secondary ? '02' : '01'}</span>
      </div>
      {weapon ? (
        <>
          <ItemArt key={weapon.item.id} item={weapon.item} large />
          <div className="weapon-info">
            <div>
              <h3>
                {weapon.item.name}{' '}
                <span className="level">
                  {['', 'I', 'II', 'III', 'IV'][weapon.entry.level ?? 1] ?? weapon.entry.level}
                </span>
              </h3>
              <p>
                {weapon.item.ammoType
                  ? `${weapon.item.ammoType} ammunition`
                  : weapon.item.description}
              </p>
            </div>
            <span className="rarity-badge">{weapon.item.rarity}</span>
          </div>
          <WeaponAttachments weapon={weapon} items={items} />
        </>
      ) : (
        <div className="empty-slot">
          <Crosshair />
          <span>No weapon equipped</span>
        </div>
      )}
    </div>
  );
}

function WeaponAttachments({ weapon, items }: { weapon: Equipped; items: Item[] }) {
  if (!weapon.entry.attachments?.length)
    return <p className="attachments-text">No attachments equipped</p>;

  return (
    <ul className="weapon-attachments" aria-label={`${weapon.item.name} attachments`}>
      {weapon.entry.attachments.map((id, index) => {
        const attachment = items.find((item) => item.id === id && item.category === 'attachment');
        return (
          <li
            className={`weapon-attachment rarity-${attachment?.rarity ?? 'common'}`}
            key={`${id}-${index}`}
          >
            {attachment ? (
              <ItemArt item={attachment} />
            ) : (
              <div className="item-fallback" aria-label="Unknown attachment">
                <Puzzle size={28} />
              </div>
            )}
            <span className="attachment-hardpoint">
              {attachment?.attachmentSlot ?? 'Attachment'}
            </span>
            <span className="attachment-name">{attachment?.name ?? id}</span>
          </li>
        );
      })}
    </ul>
  );
}

export function Equipment({ loadout, scanning = false }: { loadout: Loadout; scanning?: boolean }) {
  const { items, discoveryAudio } = useApp();
  const analysis = analyzeLoadout(loadout, items);
  const equipment: Record<'weapon' | 'augment' | 'shield', Equipped[]> = {
    weapon: [],
    augment: [],
    shield: [],
  };
  const budgets = { weapon: 2, augment: 1, shield: 1 };
  const carried = new Map<string, { item: Item; quantity: number; details: string[] }>();
  for (const entry of loadout.entries) {
    const item = items.find((i) => i.id === entry.itemId);
    if (!item || !Number.isFinite(entry.quantity) || entry.quantity < 1) continue;
    let quantity = entry.quantity;
    if (item.category === 'weapon' || item.category === 'augment' || item.category === 'shield') {
      const count = Math.min(budgets[item.category], quantity);
      for (let i = 0; i < count; i++)
        equipment[item.category].push({ entry: { ...entry, quantity: 1 }, item });
      budgets[item.category] -= count;
      quantity -= count;
    }
    if (quantity > 0) {
      const previous = carried.get(item.id) ?? { item, quantity: 0, details: [] };
      previous.quantity += quantity;
      if (item.category === 'weapon')
        previous.details.push(
          `Level ${entry.level ?? 1}${entry.attachments?.length ? `, ${entry.attachments.length} attachments` : ''}`,
        );
      carried.set(item.id, previous);
    }
  }
  const stacks: Array<{ item: Item; quantity: number; details: string }> = [];
  let stackCount = 0;
  for (const { item, quantity, details } of carried.values()) {
    const count = Math.ceil(quantity / item.stackSize);
    stackCount += count;
    for (let i = 0; i < count && stacks.length < 60; i++)
      stacks.push({
        item,
        quantity: Math.min(item.stackSize, quantity - i * item.stackSize),
        details: details.join(' · '),
      });
  }
  const emptySlots = Math.max(0, Math.min(24, analysis.capacity) - stackCount);
  const primary = equipment.weapon[0];
  const equippedItems = [
    primary,
    equipment.augment[0],
    equipment.shield[0],
    ...equipment.weapon.slice(1),
  ].filter((slot): slot is Equipped => Boolean(slot));
  function discoveryProps(index: number, item?: Item) {
    return scanning && item
      ? {
          'data-discovery': true,
          style: {
            '--discovery-delay': `${discoveryDelay(index)}ms`,
            '--discovery-duration': `${DISCOVERY_SCAN_MS}ms`,
          } as CSSProperties,
        }
      : {};
  }
  useEffect(() => {
    if (!scanning) return;
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const stop = discoveryAudio(
      [...equippedItems.map((slot) => slot.item.rarity), ...stacks.map((slot) => slot.item.rarity)],
      media.matches,
    );
    media.addEventListener('change', stop);
    return () => {
      stop();
      media.removeEventListener('change', stop);
    };
  }, [loadout, scanning, discoveryAudio]);
  return (
    <section className={`equipment ${scanning ? 'scanning' : ''}`} aria-label="Loadout equipment">
      <div className="equipment-header">
        <div>
          <Crosshair size={16} />
          <span>RAID MANIFEST</span>
        </div>
        <span className="equipment-status">
          {loadout.mode === 'true-randomizer'
            ? 'TRUE RANDOMIZER'
            : loadout.tier
              ? `${KIT_PRESENTATION[loadout.tier].name.toUpperCase()} KIT`
              : 'RANDOMIZER RESULT'}{' '}
          / READY
        </span>
      </div>
      <div className="equipment-body">
        <div className="equipped-grid">
          <div className="weapon-slots">
            <WeaponSlot
              weapon={primary}
              items={items}
              discovery={discoveryProps(0, primary?.item)}
            />
            {equipment.weapon.slice(1).map((weapon, index) => (
              <WeaponSlot
                key={index}
                weapon={weapon}
                items={items}
                secondary
                discovery={discoveryProps(equippedItems.indexOf(weapon), weapon.item)}
              />
            ))}
          </div>
          <div className="gear-slots">
            {(['augment', 'shield'] as const).map((category) => {
              const slot = equipment[category][0];
              const Icon = category === 'augment' ? Backpack : Shield;
              return (
                <div
                  className={`gear-slot rarity-${slot?.item.rarity ?? 'common'}`}
                  key={category}
                  {...discoveryProps(equippedItems.indexOf(slot), slot?.item)}
                >
                  <span className="slot-label">{category.toUpperCase()}</span>
                  {slot ? (
                    <>
                      <ItemArt key={slot.item.id} item={slot.item} />
                      <div>
                        <strong>{slot.item.name}</strong>
                        <span>
                          {category === 'augment'
                            ? `${slot.item.capacity ?? '—'} inventory slots`
                            : `${slot.item.shieldClass ?? ''} shield`}
                        </span>
                      </div>
                    </>
                  ) : (
                    <div className="empty-slot">
                      <Icon />
                      <span>Not equipped</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
        <div className="inventory-heading">
          <span>BACKPACK INVENTORY</span>
          <span>
            {analysis.slotsUsed} / {analysis.capacity} SLOTS
          </span>
        </div>
        <div className="inventory-grid">
          {stacks.map(({ item, quantity, details }, index) => (
            <div
              className={`inventory-item rarity-${item.rarity}`}
              key={`${item.id}-${index}`}
              title={details || item.name}
              {...discoveryProps(equippedItems.length + index, item)}
            >
              <span className="inventory-quantity">×{quantity}</span>
              <ItemArt item={item} />
              <strong>{item.name}</strong>
              <span className="inventory-stacks">{details || '1 slot'}</span>
            </div>
          ))}
          {Array.from({ length: emptySlots }, (_, i) => (
            <div className="inventory-empty" key={`empty-${i}`} aria-hidden="true">
              <span>+</span>
            </div>
          ))}
        </div>
        {stackCount > stacks.length && (
          <p className="inventory-overflow">
            {stackCount - stacks.length} additional inventory stacks. All quantities are included in
            the totals and JSON export.
          </p>
        )}
        <div className="inventory-free">
          {Math.max(0, analysis.capacity - analysis.slotsUsed)} free slots · Each item tile
          represents one physical stack.
        </div>
      </div>
      <div className="equipment-footer">
        <div>
          <Backpack size={16} />
          <span>
            {analysis.slotsUsed}/{analysis.capacity} <small>slots</small>
          </span>
        </div>
        <div>
          <Weight size={16} />
          <span>
            {analysis.weight.toFixed(1)}/{analysis.weightCapacity} <small>kg</small>
          </span>
        </div>
        <div className="total-value">
          <CoinAmount amount={analysis.totalValue} />
          <span>
            <small>est. value</small>
          </span>
        </div>
      </div>
      {analysis.warnings.length > 0 && (
        <div className="loadout-warnings" role="status">
          <AlertTriangle size={17} />
          <div>
            <strong>Check before heading topside</strong>
            <ul>
              {analysis.warnings.map((warning, index) => (
                <li key={index}>{warning}</li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </section>
  );
}
