import { afterEach, describe, expect, it, vi } from 'vitest';
import { CATALOG } from '../src/lib/catalog';
import { readJson, verifyOrigin } from '../src/lib/server/http';
import {
  savedCreateSchema,
  savedUpdateSchema,
  validateCatalogReferences,
} from '../src/lib/server/validation';
import { mergeUpstreamItem, upstreamPageSchema } from '../src/lib/server/upstream';

afterEach(() => vi.unstubAllEnvs());
describe('server boundaries', () => {
  it('rejects a foreign or missing origin on account writes', () => {
    vi.stubEnv('NEXTAUTH_URL', 'https://arc.example');
    expect(() =>
      verifyOrigin(
        new Request('https://arc.example/api/saved', {
          headers: { origin: 'https://evil.example' },
        }),
      ),
    ).toThrow();
    expect(() => verifyOrigin(new Request('https://arc.example/api/saved'))).toThrow();
    expect(() =>
      verifyOrigin(
        new Request('https://arc.example/api/saved', {
          headers: { origin: 'https://arc.example' },
        }),
      ),
    ).not.toThrow();
  });
  it('limits streamed body size even without a content-length header', async () => {
    const request = new Request('https://arc.example/api/saved', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ data: 'x'.repeat(129 * 1024) }),
    });
    await expect(readJson(request)).rejects.toMatchObject({ status: 413 });
  });
  it('rejects malformed JSON and unexpected fields including attempted user ownership', async () => {
    await expect(
      readJson(
        new Request('https://arc.example', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: '{',
        }),
      ),
    ).rejects.toMatchObject({ status: 400 });
    expect(
      savedCreateSchema.safeParse({
        kind: 'preset',
        name: 'A',
        userId: 'someone-else',
        data: {
          slots: [
            { id: 'weapon', category: 'weapon', pool: ['ferro'], min: 1, max: 1, optional: false },
          ],
        },
      }).success,
    ).toBe(false);
    expect(savedUpdateSchema.safeParse({ kind: 'loadout' }).success).toBe(false);
  });
  it('accepts reusable rules and rejects exact loadout saves', () => {
    expect(
      savedCreateSchema.safeParse({
        kind: 'preset',
        name: 'Rules',
        data: {
          slots: [
            { id: 'weapon', category: 'weapon', pool: ['ferro'], min: 1, max: 1, optional: false },
          ],
        },
      }).success,
    ).toBe(true);
    expect(
      savedCreateSchema.safeParse({
        kind: 'loadout',
        name: 'Exact build',
        data: {
          entries: [{ itemId: 'ferro', quantity: 1 }],
          generatedAt: new Date().toISOString(),
        },
      }).success,
    ).toBe(false);
    expect(savedUpdateSchema.safeParse({ kind: 'loadout', name: 'New name' }).success).toBe(false);
  });
  it('rejects invalid ranges and unknown item IDs but permits experimental compatibility', () => {
    expect(
      savedCreateSchema.safeParse({
        kind: 'preset',
        name: 'A',
        data: {
          slots: [{ id: 'x', category: 'weapon', pool: [], min: 10, max: 1, optional: false }],
        },
      }).success,
    ).toBe(false);
    expect(() =>
      validateCatalogReferences('preset', {
        slots: [
          { id: 'x', category: 'weapon', pool: ['unknown'], min: 1, max: 1, optional: false },
        ],
      }),
    ).toThrow('Unknown item');
    const shield = CATALOG.find((item) => item.category === 'shield')!;
    expect(() =>
      validateCatalogReferences('preset', {
        slots: [
          {
            id: 'shield',
            category: 'shield',
            pool: [shield.id],
            min: 999,
            max: 999,
            optional: false,
          },
        ],
      }),
    ).not.toThrow();
  });
  it('validates upstream shape and does not trust unapproved artwork domains', () => {
    expect(upstreamPageSchema.safeParse({ data: 'changed shape' }).success).toBe(false);
    const item = CATALOG[0];
    const merged = mergeUpstreamItem(item, {
      id: item.id,
      name: item.name,
      icon: 'https://evil.example/tracking.png',
      stat_block: { stackSize: 0 },
    });
    expect(merged.id).toBe(item.id);
    expect(merged.image).toBe(item.image);
    expect(merged.stackSize).toBe(item.stackSize);
  });
  it('matches the engine when a weapon pool mixes upgrade eligibility', () => {
    const weapons = CATALOG.filter((item) => item.category === 'weapon');
    const singleLevel = weapons.find((item) => item.maxLevel === 1)!;
    const upgradeable = weapons.find((item) => (item.maxLevel ?? 4) === 4)!;
    const slot = {
      id: 'primary',
      category: 'weapon' as const,
      pool: [singleLevel.id, upgradeable.id],
      min: 1,
      max: 1,
      optional: false,
      levelMin: 2,
      levelMax: 4,
    };
    expect(() => validateCatalogReferences('preset', { slots: [slot] })).not.toThrow();
    expect(() =>
      validateCatalogReferences('preset', { slots: [{ ...slot, fixedItemId: singleLevel.id }] }),
    ).toThrow('No eligible weapon');
    expect(() =>
      validateCatalogReferences('preset', { slots: [{ ...slot, pool: [singleLevel.id] }] }),
    ).toThrow('No eligible weapon');
    expect(() =>
      validateCatalogReferences('preset', {
        slots: [{ ...slot, pool: [singleLevel.id], optional: true }],
      }),
    ).not.toThrow();
  });
});
