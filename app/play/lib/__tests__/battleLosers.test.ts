import { describe, expect, it } from 'vitest';
import { CARDS } from '@/lib/cards/lookup';
import { losersOf, type Fighter } from '../battleLosers';
import type { TableCard } from '../tableCard';

function card(name: string, ownerId: string, over: Partial<TableCard> = {}): TableCard {
  const c = CARDS.find((x) => x.name === name);
  if (!c) throw new Error(`No card "${name}"`);
  return { id: name, name, img: c.imgFile, ownerId, zone: 'battle', type: c.type, alignment: c.alignment, specialAbility: c.specialAbility, brigade: c.brigade,
    strength: c.strength, toughness: c.toughness, identifier: c.identifier, reference: c.reference, cardClass: c.class, notes: '', ...over };
}
const num = (s: string) => parseInt(s, 10) || 0;
const plain = { specialAbility: '' };

/** Attackers against defenders, by their printed numbers. */
function end(attackers: TableCard[], defenders: TableCard[], { won = true, negated = [] as string[], unknown = false } = {}) {
  const fighters: Fighter[] = [...attackers.map((c) => ({ card: c, seat: '0' as const })), ...defenders.map((c) => ({ card: c, seat: '1' as const }))];
  const sum = (side: TableCard[]) => ({ str: side.reduce((n, c) => n + num(c.strength), 0), tgh: side.reduce((n, c) => n + num(c.toughness), 0), hasUnknown: unknown });
  const { discard, ask } = losersOf({ won, attacker: '0', fighters, totals: { 0: sum(attackers), 1: sum(defenders) }, cards: [...attackers, ...defenders], isNegated: (id) => negated.includes(id) });
  return { discard, ask: ask.map((a) => a.ids) };
}
const hero = (n: string, str: number, tgh: number, over: Partial<TableCard> = {}) => card('Adino, the Eznite', 'a', { id: n, strength: String(str), toughness: String(tgh), ...plain, ...over });
const evil = (n: string, str: number, tgh: number, over: Partial<TableCard> = {}) => card('King Achish [L]', 'd', { id: n, strength: String(str), toughness: String(tgh), ...plain, ...over });

describe('by the numbers', () => {
  it('discards the evil character that lost, and keeps the Hero', () => {
    expect(end([hero('h', 10, 10)], [evil('e', 5, 5)])).toEqual({ discard: ['e'], ask: [] });
  });
  it('discards both sides in a mutual destruction', () => {
    expect(end([hero('h', 10, 5)], [evil('e', 5, 10)])).toEqual({ discard: ['e', 'h'], ask: [] });
  });
  it('discards the whole band', () => {
    expect(end([hero('h', 10, 10)], [evil('e', 2, 5), evil('f', 2, 5)])).toEqual({ discard: ['e', 'f'], ask: [] });
  });
  it('discards the Heroes that lost when the battle just ends', () => {
    expect(end([hero('h', 3, 5)], [evil('e', 5, 10)], { won: false })).toEqual({ discard: ['h'], ask: [] });
  });
  it('discards nobody in a stalemate', () => {
    expect(end([hero('h', 3, 8)], [evil('e', 3, 8)], { won: false })).toEqual({ discard: [], ask: [] });
  });
  it('discards nobody when there was nobody to fight', () => {
    expect(end([hero('h', 3, 8)], [])).toEqual({ discard: [], ask: [] });
    expect(end([], [evil('e', 3, 8)], { won: false })).toEqual({ discard: [], ask: [] });
  });
});

describe('asks', () => {
  it('when the numbers say that the loser holds', () => {
    expect(end([hero('h', 3, 8)], [evil('e', 3, 8)])).toEqual({ discard: [], ask: [['e']] });
  });
  it('about both sides when the numbers say that the attacker lost the battle they won', () => {
    expect(end([hero('h', 3, 5)], [evil('e', 5, 10)])).toEqual({ discard: [], ask: [['e'], ['h']] });
  });
  it('when a number is unknown', () => {
    expect(end([hero('h', 3, 8)], [evil('e', 3, 8)], { unknown: true })).toEqual({ discard: [], ask: [['e'], ['h']] });
  });
  it('when the battle just ends though the attacker was winning', () => {
    expect(end([hero('h', 10, 10)], [evil('e', 5, 5)], { won: false })).toEqual({ discard: [], ask: [['e']] });
  });
  it('about first strike, only in a mutual destruction', () => {
    const quick = { specialAbility: 'First Strike.' };
    expect(end([hero('h', 10, 5, quick)], [evil('e', 5, 10)])).toEqual({ discard: ['e'], ask: [['h']] });
    expect(end([hero('h', 10, 5)], [evil('e', 4, 10, quick)])).toEqual({ discard: ['e'], ask: [] });
  });
  it('not about first strike that is negated', () => {
    expect(end([hero('h', 10, 5, { specialAbility: 'First Strike.' })], [evil('e', 5, 10)], { negated: ['h'] })).toEqual({ discard: ['e', 'h'], ask: [] });
  });
});

it('a protected character is discarded like any other', () => {
  const archelaus = card('Herod Archelaus (GoC)', 'd');
  expect(end([hero('h', 12, 12)], [archelaus])).toEqual({ discard: [archelaus.id], ask: [] });
});

it('a character that is still in battle was not ignored', () => {
  expect(end([hero('h', 12, 12, { specialAbility: 'Ignore giants.' })], [evil('e', 5, 5, { identifier: 'Giant' })])).toEqual({ discard: ['e'], ask: [] });
});
