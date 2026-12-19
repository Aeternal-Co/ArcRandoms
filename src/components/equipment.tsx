'use client';
import { Backpack, Coins, Shield, Weight, AlertTriangle, Crosshair, Puzzle } from 'lucide-react';
import { analyzeLoadout } from '@/lib/engine';
import type { Item, Loadout, LoadoutEntry } from '@/lib/types';
import { useApp } from './app-provider';
import { ItemArt } from './item-art';

type Equipped = { entry: LoadoutEntry; item: Item };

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
  const { items } = useApp();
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
  return (
    <section className={`equipment ${scanning ? 'scanning' : ''}`} aria-label="Loadout equipment">
      <div className="equipment-header">
        <div>
          <Crosshair size={16} />
          <span>RAID MANIFEST</span>
        </div>
        <span className="equipment-status">
          {loadout.tier ? `${loadout.tier.toUpperCase()} KIT` : 'RANDOMIZER RESULT'} / READY
        </span>
      </div>
      <div className="equipment-body">
        <div className="equipped-grid">
          <div className={`weapon-slot rarity-${primary?.item.rarity ?? 'common'}`}>
            <div className="slot-label">
              PRIMARY WEAPON <span>01</span>
            </div>
            {primary ? (
              <>
                <ItemArt key={primary.item.id} item={primary.item} large />
                <div className="weapon-info">
                  <div>
                    <h3>
                      {primary.item.name}{' '}
                      <span className="level">
                        {['', 'I', 'II', 'III', 'IV'][primary.entry.level ?? 1] ??
                          primary.entry.level}
                      </span>
                    </h3>
                    <p>
                      {primary.item.ammoType
                        ? `${primary.item.ammoType} ammunition`
                        : primary.item.description}
                    </p>
                  </div>
                  <span className="rarity-badge">{primary.item.rarity}</span>
                </div>
                <WeaponAttachments weapon={primary} items={items} />
              </>
            ) : (
              <div className="empty-slot">
                <Crosshair />
                <span>No weapon equipped</span>
              </div>
            )}
          </div>
          <div className="gear-slots">
            {(['augment', 'shield'] as const).map((category) => {
              const slot = equipment[category][0];
              const Icon = category === 'augment' ? Backpack : Shield;
              return (
                <div className={`gear-slot rarity-${slot?.item.rarity ?? 'common'}`} key={category}>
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
        {equipment.weapon.slice(1).map(({ entry, item }, index) => (
          <div className={`extra-weapon rarity-${item.rarity}`} key={index}>
            <ItemArt item={item} />
            <div className="secondary-weapon-info">
              <strong>
                Secondary · {item.name} · Level {entry.level ?? 1}
              </strong>
              <WeaponAttachments weapon={{ entry, item }} items={items} />
            </div>
          </div>
        ))}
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
          <Coins size={17} />
          <span>
            {analysis.totalValue.toLocaleString()} <small>est. value</small>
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
