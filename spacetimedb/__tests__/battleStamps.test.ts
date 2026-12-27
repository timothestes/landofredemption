import { describe, it, expect } from 'vitest';
import { stampsToClear } from '../src/battleStamps';

let nextId = 1n;
const noted = (card: bigint, note: string, phase = 'battle', turnNumber = 3n) => ({
  id: nextId++, actionType: 'SET_NOTE', payload: JSON.stringify({ cardInstanceId: card.toString(), note }), phase, turnNumber,
});
const card = (id: bigint, notes: string) => ({ id, notes });

describe('stampsToClear', () => {
  it('takes the stamps put on during the battle', () => {
    const cards = [card(1n, 'Negated'), card(2n, 'prevented '), card(3n, 'Interrupted'), card(4n, '')];
    const log = [noted(1n, 'Negated'), noted(2n, 'prevented'), noted(3n, 'Interrupted')];
    expect(stampsToClear(cards, log, 3n)).toEqual([1n, 2n, 3n]);
  });

  it('leaves a stamp from before the battle, as Three Woes puts on in upkeep', () => {
    expect(stampsToClear([card(1n, 'Negated')], [noted(1n, 'Negated', 'upkeep')], 3n)).toEqual([]);
    expect(stampsToClear([card(1n, 'Negated')], [noted(1n, 'Negated', 'battle', 2n)], 3n)).toEqual([]);
  });

  it('goes by the last time the note was set', () => {
    const log = [noted(1n, 'Negated', 'upkeep'), noted(1n, ''), noted(1n, 'Negated')];
    expect(stampsToClear([card(1n, 'Negated')], log, 3n)).toEqual([1n]);
  });

  it('never touches another note', () => {
    expect(stampsToClear([card(1n, 'Negated by Hophni')], [noted(1n, 'Negated by Hophni')], 3n)).toEqual([]);
  });
});
