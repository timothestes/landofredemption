import { describe, expect, it } from 'vitest';
import { isNegatedNote, noteStampLayout, noteStampWord, type NoteStampWord } from '../negatedStamp';

describe('which note is stamped', () => {
  it('is "Negated", however it was typed', () => {
    for (const note of ['Negated', 'negated', 'NEGATED', '  Negated ', 'nEgAtEd\n']) {
      expect(isNegatedNote(note)).toBe(true);
      expect(noteStampWord(note)).toBe('NEGATED');
    }
  });

  it('is "Prevented" and "Interrupted" too, however they were typed', () => {
    for (const note of ['Prevented', 'prevented', ' PREVENTED\n']) {
      expect(noteStampWord(note)).toBe('PREVENTED');
      expect(isNegatedNote(note)).toBe(false);
    }
    for (const note of ['Interrupted', 'interrupted ', '\tINTERRUPTED']) {
      expect(noteStampWord(note)).toBe('INTERRUPTED');
    }
  });

  it('is no other note, and no missing one', () => {
    for (const note of ['', 'Negated!', 'Not negated', 'Negated by Samson', 'Prevented by Samson', 'Interrupt', 'Protected', null, undefined]) {
      expect(isNegatedNote(note)).toBe(false);
      expect(noteStampWord(note)).toBeNull();
    }
  });
});

describe('the stamp across a card', () => {
  const PHONE_CARD = 59;
  const DESKTOP_CARD = 84;
  const WORDS: NoteStampWord[] = ['NEGATED', 'PREVENTED', 'INTERRUPTED'];
  const lettersWide = (word: string, fontSize: number) => word.length * 0.74 * fontSize;

  it('is a little wider than the card, with letters that fit it', () => {
    for (const cardWidth of [PHONE_CARD, DESKTOP_CARD, 140]) {
      const plate = noteStampLayout(cardWidth, 'NEGATED');
      expect(plate.width).toBeCloseTo(cardWidth * 1.16, 5);
      expect(lettersWide('NEGATED', plate.fontSize)).toBeLessThan(plate.width);
      expect(plate.height).toBeGreaterThan(plate.fontSize);
    }
  });

  it('fits every word on one line, on every size of card', () => {
    for (const word of WORDS) {
      for (const cardWidth of [30, PHONE_CARD, DESKTOP_CARD, 140]) {
        const plate = noteStampLayout(cardWidth, word);
        expect(lettersWide(word, plate.fontSize), `${word} on ${cardWidth}`).toBeLessThan(plate.width);
        expect(plate.width).toBeGreaterThanOrEqual(cardWidth * 1.16 - 1e-9);
      }
    }
  });

  it('has letters a learner can read on a phone, and bigger ones on a bigger card', () => {
    expect(noteStampLayout(PHONE_CARD, 'NEGATED').fontSize).toBeGreaterThanOrEqual(11);
    for (const word of WORDS) {
      expect(noteStampLayout(DESKTOP_CARD, word).fontSize).toBeGreaterThan(noteStampLayout(PHONE_CARD, word).fontSize);
    }
  });

  it('keeps "INTERRUPTED" at 8px letters on a phone card, on a plate only a little wider than the card', () => {
    const plate = noteStampLayout(PHONE_CARD, 'INTERRUPTED');
    expect(plate.fontSize).toBeGreaterThanOrEqual(8);
    expect(lettersWide('INTERRUPTED', plate.fontSize)).toBeLessThan(plate.width);
    expect(plate.width).toBeLessThanOrEqual(PHONE_CARD * 1.25);
  });

  it('grows past a small card instead of shrinking the letters under 8px', () => {
    const plate = noteStampLayout(30, 'NEGATED');
    expect(plate.fontSize).toBe(8);
    expect(plate.width).toBeGreaterThan(30 * 1.16);
    expect(lettersWide('NEGATED', plate.fontSize)).toBeLessThan(plate.width);
  });
});
