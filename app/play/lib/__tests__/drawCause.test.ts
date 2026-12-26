import { describe, it, expect } from 'vitest';
import { CARDS } from '@/lib/cards/lookup';
import { drawCauses, drawRules } from '../drawCause';

const ME = 1n;
const OPP = 2n;

const card = (id: number, name: string, cardType: string, specialAbility: string) => ({ id: BigInt(id), cardName: name, cardType, specialAbility });
const JOHN = card(1, 'John', 'Hero', 'You may draw 2. Cannot be negated.');
const MARY = card(2, 'Mary', 'Hero', 'You may draw 1.');
const PAUL = card(3, 'Paul', 'Hero', 'You may draw 2.');
const PETER = card(4, 'Peter', 'Hero', 'May band to a Hero.');
const SCROLL = card(5, 'Scroll', 'GE', 'Opponent must draw 1.');
const FEAST = card(6, 'Feast', 'GE', 'You may draw X (limit 3).');
const CARDS_IN_GAME = [JOHN, MARY, PAUL, PETER, SCROLL, FEAST];

type Entry = [string, object?, bigint?];
const enter = (c: { id: bigint }, who = ME): Entry => ['ENTER_BATTLE', { cardInstanceId: c.id.toString() }, who];
const draws = (n: number, who = ME): Entry => ['DRAW_MULTIPLE', { count: String(n) }, who];

/** Whose draw each draw entry is, in order; '?' where it cannot be told. */
function told(...entries: Entry[]): string[] {
  const actions = entries.map(([actionType, payload, playerId = ME], i) => ({ id: BigInt(i + 1), actionType, playerId, payload: payload ? JSON.stringify(payload) : '' }));
  const causes = drawCauses(actions, CARDS_IN_GAME, true);
  return actions.filter((a) => /DRAW/.test(a.actionType)).map((a) => causes.get(a.id.toString())?.cardName ?? '?');
}

describe('which card caused a draw', () => {
  it('tells banded Heroes apart by how many they draw', () => {
    expect(told(enter(PETER), enter(JOHN), enter(MARY), draws(2), draws(1))).toEqual(['John', 'Mary']);
    expect(told(enter(JOHN), enter(MARY), draws(1), draws(2))).toEqual(['Mary', 'John']);
  });

  it('gives each of two equal draws to the Hero that had just come in', () => {
    expect(told(enter(JOHN), draws(2), enter(PAUL), draws(2))).toEqual(['John', 'Paul']);
  });

  it('does not guess when two Heroes that draw the same came in together', () => {
    expect(told(enter(JOHN), enter(PAUL), draws(2))).toEqual(['?']);
  });

  it('counts Draw pressed twice as one draw of 2, around a Lost Soul and the other player', () => {
    expect(told(enter(JOHN), enter(MARY), ['DRAW'], ['MOVE_CARD', { from: 'deck', to: 'land-of-bondage', redirected: 'drew' }], ['PASS_INITIATIVE', {}, OPP], ['DRAW'])).toEqual(['John', 'John']);
  });

  it('does not guess when no card fits, or the wrong player drew', () => {
    expect(told(enter(PETER), draws(2))).toEqual(['?']);
    expect(told(enter(JOHN), draws(3))).toEqual(['?']);
    expect(told(enter(JOHN), draws(2, OPP))).toEqual(['?']);
    expect(told(enter(SCROLL), draws(1, OPP))).toEqual(['Scroll']);
  });

  it('lets a draw X card draw up to its limit', () => {
    expect(told(enter(PETER), enter(FEAST), draws(3))).toEqual(['Feast']);
    expect(told(enter(PETER), enter(FEAST), draws(4))).toEqual(['?']);
  });

  it('waits for a character to enter battle, and takes the log at its word for a right-click ability', () => {
    expect(told(enter(PETER), ['MOVE_CARD', { cardInstanceId: '1', from: 'hand', to: 'territory' }], draws(2))).toEqual(['?']);
    expect(told(enter(JOHN), ['DRAW_BOTTOM_OF_DECK', { count: 2, sourceCardName: 'Balaam' }], draws(2))).toEqual(['Balaam', 'John']);
  });
});

describe('reading draws off real cards', () => {
  const allowed = (name: string) => drawRules(CARDS.find((c) => c.name === name)!.specialAbility)
    .map((r) => `${r.by} ${[1, 2, 3, 4].filter(r.allows).join('')}`);

  it('reads who draws and how many', () => {
    expect(allowed('Egyptian Horsemen [K]')).toEqual(['controller 2']);
    expect(allowed('Duplicity (GoC)')).toEqual(['anyone 123']);
    expect(allowed('Jacob\'s Rods [RR2]')).toEqual(['controller 13']);
    expect(allowed('Meeting the Messiah')).toEqual(['anyone 2']);
  });

  it('skips the draw pile, draw abilities, upkeep draws and STAR abilities', () => {
    expect(allowed('Cubus')).toEqual([]);
    expect(allowed('Goliath (LoC)')).toEqual([]);
    expect(allowed('7 Years of Plenty [RR2]')).toEqual([]);
    expect(allowed('Untouchable (GoC)')).toEqual([]);
    expect(allowed('Magnifying Multitude (GoC)')).toEqual(['controller 2']);
  });
});
