import { describe, expect, it } from 'vitest';
import { cardsToStamp, stampLayout } from '../lessonStampPlacement';

// A card in battle on a phone held sideways, and on a desktop.
const PHONE_CARD = { left: 500, top: 150, width: 59, height: 83 };
const DESKTOP_CARD = { left: 500, top: 340, width: 54, height: 76 };
const BIG_CARD = { left: 100, top: 100, width: 160, height: 224 };

describe('which cards are stamped', () => {
  const table = [
    { id: '1', name: 'Deborah', note: 'Negated' },
    { id: '2', name: 'Samson', note: '' },
    { id: '3', name: 'Giant', note: 'Prevented' },
  ];

  it('is every card with a note, with the note as the word', () => {
    expect(cardsToStamp(table)).toEqual([{ id: '1', note: 'Negated' }, { id: '3', note: 'Prevented' }]);
  });

  it('drops a card whose note has been cleared', () => {
    const cleared = table.map((c) => (c.id === '1' ? { ...c, note: '' } : c));
    expect(cardsToStamp(cleared)).toEqual([{ id: '3', note: 'Prevented' }]);
    expect(cardsToStamp(table.map((c) => ({ ...c, note: '' })))).toEqual([]);
  });
});

describe('the stamp over a card with a note', () => {
  it('sits across the card, a little wider than it, centred on it', () => {
    const plate = stampLayout(PHONE_CARD, 'NEGATED');
    expect(plate.width).toBeGreaterThan(PHONE_CARD.width);
    expect(plate.width).toBeLessThan(PHONE_CARD.width * 1.25);
    expect(plate.left + plate.width / 2).toBeCloseTo(PHONE_CARD.left + PHONE_CARD.width / 2, 5);
    // Over the picture: inside the card, top to bottom.
    expect(plate.top).toBeGreaterThan(PHONE_CARD.top);
    expect(plate.top + plate.height).toBeLessThan(PHONE_CARD.top + PHONE_CARD.height);
  });

  it.each(['NEGATED', 'PREVENTED', 'INTERRUPTED'])('prints %s large enough to read, whole, on a phone and a desktop', (word) => {
    for (const card of [PHONE_CARD, DESKTOP_CARD]) {
      const plate = stampLayout(card, word);
      // The table's own note pill is about 5px tall on a phone.
      expect(plate.fontSize).toBeGreaterThanOrEqual(8);
      // The word fits the plate on one line, with room inside the border
      // (bold capitals run about 0.74 of the font size each).
      expect(word.length * plate.fontSize * 0.74 + plate.fontSize * 0.8).toBeLessThanOrEqual(plate.width);
      // Still centred on the card.
      expect(plate.left + plate.width / 2).toBeCloseTo(card.left + card.width / 2, 5);
    }
  });

  it('widens the plate for a long word on a small card, and stops at a limit', () => {
    // A desktop's cards are narrower than a phone's: eleven letters need more than the usual plate.
    expect(stampLayout(DESKTOP_CARD, 'INTERRUPTED').width).toBeGreaterThan(stampLayout(DESKTOP_CARD, 'NEGATED').width);
    expect(stampLayout(DESKTOP_CARD, 'X'.repeat(40)).width).toBeLessThanOrEqual(DESKTOP_CARD.width * 1.6);
  });

  it('prints a shorter word larger', () => {
    expect(stampLayout(PHONE_CARD, 'NEGATED').fontSize).toBeGreaterThan(stampLayout(PHONE_CARD, 'INTERRUPTED').fontSize);
    expect(stampLayout(PHONE_CARD, 'NEGATED').fontSize).toBeGreaterThanOrEqual(11);
  });

  it('grows with the card, up to a limit for a short word', () => {
    expect(stampLayout(DESKTOP_CARD, 'NEGATED').fontSize).toBeLessThan(stampLayout(BIG_CARD, 'NEGATED').fontSize);
    expect(stampLayout(BIG_CARD, 'NO').fontSize).toBeLessThanOrEqual(BIG_CARD.width * 0.3);
  });

  it('never goes below a readable size, however long the note', () => {
    expect(stampLayout(PHONE_CARD, 'X'.repeat(40)).fontSize).toBe(8);
    expect(stampLayout(PHONE_CARD, '').fontSize).toBeGreaterThan(0);
  });
});
