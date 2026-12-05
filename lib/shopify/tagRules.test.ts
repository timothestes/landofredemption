import { describe, it, expect } from 'vitest';
import { CARDS } from '@/lib/cards/lookup';
import { desiredTags, MANAGED_TAGS } from './tagRules';
import { productFromCard } from './productFromCard';

// Tag output is independent of price/image/status/abbrev — pass fixed opts and
// card.set as the abbrev so no warnings-only paths change anything tag-related.
const BUILD_OPTS = { price: '1.00', imageUrl: null, status: 'DRAFT' as const };

describe('desiredTags characterization vs productFromCard', () => {
  it('emits IDENTICAL tags to productFromCard for every card in CARDS', () => {
    for (const card of CARDS) {
      const viaProduct = productFromCard(card, card.set, BUILD_OPTS).input.tags;
      expect(
        desiredTags(card),
        `tag mismatch for ${card.name}|${card.set}|${card.imgFile}`,
      ).toEqual(viaProduct);
    }
  });

  it('every tag desiredTags emits is in MANAGED_TAGS (over all of CARDS)', () => {
    for (const card of CARDS) {
      for (const tag of desiredTags(card)) {
        expect(
          MANAGED_TAGS.has(tag),
          `unmanaged tag "${tag}" emitted for ${card.name}|${card.set}|${card.imgFile}`,
        ).toBe(true);
      }
    }
  });

  it('MANAGED_TAGS contains the rule constants and YTG brigade tag names', () => {
    const expected = [
      // TYPE_TAGS values
      'Hero', 'Good Enhancement', 'Evil Enhancement', 'Evil Character', 'Artifact',
      'Lost Soul', 'Dominant', 'Fortress', 'Site', 'City', 'Covenant', 'Curse',
      // brigade tag names (canonical names mapped through BRIGADE_TAGS)
      'Gold', 'Red', 'Silver', 'Teal', 'White', 'Green', 'Purple', 'Blue', 'Clay',
      'Brown', 'Evil Gold', 'Crimson', 'Black', 'Gray', 'Orange', 'Pale Green',
      // rarity / legality (new name + retired name) / promo / dual
      'Legacy Rare', 'Ultra Rare', 'Limited Cards', 'Rotation Cards', 'Promos', 'Dual Alignment',
      // spot-check officialSet values enumerated from card data
      'Kings', 'Prophecies of Christ', "Israel's Inheritance", 'Promo',
    ];
    for (const tag of expected) {
      expect(MANAGED_TAGS.has(tag), `missing managed tag "${tag}"`).toBe(true);
    }
    // 'Good Gold' is a canonical brigade NAME but never a tag — BRIGADE_TAGS maps it to 'Gold'.
    expect(MANAGED_TAGS.has('Good Gold')).toBe(false);
  });
});

describe('Covenant, Curse and Limited tags (YTG, Dec 2026)', () => {
  const covenants = CARDS.filter(c => c.type === 'Covenant');
  const curses = CARDS.filter(c => c.type === 'Curse');

  it('every Covenant is also tagged Good Enhancement and Artifact', () => {
    expect(covenants.length).toBeGreaterThan(0);
    for (const card of covenants) {
      expect(desiredTags(card), `${card.name}|${card.set}`).toEqual(
        expect.arrayContaining(['Covenant', 'Good Enhancement', 'Artifact']),
      );
      expect(desiredTags(card)).not.toContain('Evil Enhancement');
    }
  });

  it('every Curse is also tagged Evil Enhancement and Artifact', () => {
    expect(curses.length).toBeGreaterThan(0);
    for (const card of curses) {
      expect(desiredTags(card), `${card.name}|${card.set}`).toEqual(
        expect.arrayContaining(['Curse', 'Evil Enhancement', 'Artifact']),
      );
      expect(desiredTags(card)).not.toContain('Good Enhancement');
    }
  });

  it('the extra enhancement tags never make a card Dual Alignment', () => {
    for (const card of [...covenants, ...curses]) {
      expect(desiredTags(card), `${card.name}|${card.set}`).not.toContain('Dual Alignment');
    }
  });

  it('Limited-legal cards get Limited Cards, and nothing gets Rotation Cards any more', () => {
    for (const card of CARDS) {
      const tags = desiredTags(card);
      expect(tags).not.toContain('Rotation Cards');
      expect(tags.includes('Limited Cards'), `${card.name}|${card.set}`).toBe(card.legality === 'Rotation');
    }
  });
});
