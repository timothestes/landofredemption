import { describe, expect, it } from 'vitest';
import { CARD_ABILITIES } from '@/lib/cards/cardAbilities';
import { findCard } from '@/lib/cards/lookup';
import { chosenSide, opponentsToChoose, type ChooseOpponent } from '../chooseOpponent';
import type { TableCard } from '../tableCard';

const ME = '1';
const THEM = '2';
const card = (name: string, ownerId: string, more: Partial<TableCard> = {}): TableCard => {
  const c = findCard(name);
  if (!c) throw new Error(`no card ${name}`);
  return { id: `${name}:${ownerId}`, img: c.imgFile, zone: 'territory', notes: '', ...c, ownerId, ...more };
};
const abilityOf = (name: string) => CARD_ABILITIES[name].find((a): a is ChooseOpponent => a.type === 'choose_opponent')!;
const chosen = (name: string, cards: TableCard[], attacker = ME) => {
  const source = card(name, ME, { zone: 'battle' });
  const side = chosenSide(abilityOf(name), source, attacker);
  return side && opponentsToChoose(abilityOf(name), source, side, cards).map((c) => c.name);
};

describe('choose opponent', () => {
  const daniel = 'Daniel, the Treasured';
  const herod = 'Herod the Great (GoC)';

  it('takes their Evil Characters in a Territory, and only those', () => {
    expect(chosen(daniel, [
      card(herod, THEM), card(herod, ME), card(daniel, THEM),
      card('Hamor', THEM, { zone: 'hand' }), card('Cassander of Macedon', THEM, { zone: 'battle' }), card('The Loosed Leaders', THEM, { faceDown: true }),
    ])).toEqual([herod]);
  });

  it('goes by who owns a character, not by who has it', () => {
    expect(chosen(daniel, [card(herod, ME, { borrowed: true }), card('Hamor', THEM, { borrowed: true })])).toEqual([herod]);
  });

  it('keeps to what the card asks for', () => {
    const cards = [card('The Loosed Leaders', THEM), card('Hamor', THEM), card(herod, THEM), card(daniel, THEM)];
    expect(chosen('Reuben, the Preeminent', cards)).toEqual(['Hamor']);
    expect(chosen('King Amaziah [RR2]', cards)).toEqual(['Hamor', herod]);
    // "A human to block": a Hero cannot be on that side.
    expect(chosen('Ruth, the Retainer [2026 - National]', cards)).not.toContain(daniel);
  });

  it('is for the other side of the battle', () => {
    expect(chosen(daniel, [card(herod, THEM)], THEM)).toBeNull();
    expect(chosen(herod, [card(daniel, THEM)], ME)).toBeNull();
    expect(chosen(herod, [card(daniel, THEM), card('Hamor', THEM)], THEM)).toEqual([daniel]);
  });

  it('Snatched Spear chooses for whichever side is across', () => {
    const cards = [card(daniel, THEM), card('Hamor', THEM)];
    expect(chosen('Snatched Spear', cards, ME)).toEqual(['Hamor']);
    expect(chosen('Snatched Spear', cards, THEM)).toEqual([daniel]);
  });
});
