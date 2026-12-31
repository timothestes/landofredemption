import { describe, expect, it } from 'vitest';
import { CARDS } from '@/lib/cards/lookup';
import { asPlayed } from '../conditions';
import { withX } from '../battleMath';
import type { TableCard } from '../tableCard';
import { valueOfX } from '../xValue';

const ME = '1';
const FOE = '2';

let nextId = 1;
/** A real card, face up in `ownerId`'s Territory unless said otherwise. */
function card(name: string, ownerId: string, over: Partial<TableCard> = {}): TableCard {
  const c = CARDS.find((x) => x.name === name);
  if (!c) throw new Error(`No card "${name}"`);
  return { id: String(nextId++), name, img: c.imgFile, ownerId, zone: 'territory', type: c.type, alignment: c.alignment, specialAbility: c.specialAbility,
    brigade: c.brigade, strength: c.strength, toughness: c.toughness, identifier: c.identifier, reference: c.reference, notes: '', ...over };
}
/** A made-up card with only what a test needs. */
const made = (type: string, ownerId: string, over: Partial<TableCard> = {}): TableCard => ({
  id: String(nextId++), name: 'Made up', img: '', ownerId, zone: 'territory', type, alignment: '', specialAbility: 'x', brigade: '',
  strength: '', toughness: '', identifier: '', reference: '', notes: '', ...over,
});
const hero = (brigade: string, over: Partial<TableCard> = {}, ownerId = FOE) => made('Hero', ownerId, { alignment: 'Good', brigade, ...over });
const evil = (brigade: string, over: Partial<TableCard> = {}, ownerId = FOE) => made('Evil Character', ownerId, { alignment: 'Evil', brigade, ...over });
const x = (source: TableCard, ...cards: TableCard[]) => {
  const all = [source, ...cards];
  return valueOfX(source, { battle: all.filter((c) => c.zone === 'battle'), others: all.filter((c) => c.zone !== 'battle') });
};
const hand = (ownerId: string, n: number) => Array.from({ length: n }, () => made('', ownerId, { zone: 'hand' }));

describe('valueOfX: the Outsiders', () => {
  it('counts the cards in the right hand', () => {
    const hands = [...hand(ME, 3), ...hand(FOE, 7)];
    for (const set of ['RoJ', 'RoJ AB']) {
      expect(x(card(`Outsiders (Gray/Pale Green) (${set})`, ME), ...hands)).toBe(3);
      expect(x(card(`Outsiders (Brown/Crimson) (${set})`, ME), ...hands)).toBe(7);
    }
  });

  it("counts opponent's good brigades, each once, on good cards in play only", () => {
    for (const set of ['RoJ', 'RoJ AB']) {
      const outsiders = card(`Outsiders (Black/Gold) (${set})`, ME, { zone: 'battle' });
      expect(x(outsiders)).toBe(0);
      expect(x(outsiders,
        hero('Blue'), hero('Blue/Red', { zone: 'battle' }), made('GE', FOE, { alignment: 'Good', brigade: 'Purple', zone: 'battle' }),
        hero('Green', {}, ME), evil('Gold'), made('Site', FOE, { alignment: 'Neutral', brigade: 'White' }),
        hero('Teal', { zone: 'discard' }), hero('Clay', { faceDown: true }), hero('Silver', { zone: 'land-of-bondage' }),
      ), set).toBe(3);
      expect(x(outsiders, hero('Multi'))).toBe(9);
    }
  });
});

describe('valueOfX: brigades', () => {
  const outsiders = () => card('Outsiders (Black/Gold) (RoJ)', ME);
  it('goes by the side in use', () => {
    expect(x(outsiders(), hero('Purple (Clay)'), hero('Purple'))).toBe(1);
    expect(x(outsiders(), hero('Purple (Clay)', { isMeek: true }), hero('Purple'))).toBe(2);
  });
  it('is in doubt for a card that could be good or evil, unless it adds nothing', () => {
    const either = made('GE/EE', FOE, { alignment: 'Neutral', brigade: 'Green (Pale Green)' });
    expect(x(outsiders(), either)).toBeNull();
    expect(x(outsiders(), either, hero('Green'))).toBe(1);
  });
  it('knows which half was played', () => {
    const played = asPlayed(made('GE/EE', FOE, { alignment: 'Neutral', brigade: 'Green (Crimson)', zone: 'battle' }), false, [evil('Black', { zone: 'battle' })]);
    const boanerges = card('Boanerges (GoC)', ME, { zone: 'battle' }); // evil brigades in play
    expect(x(boanerges, played)).toBe(1);
    expect(x(outsiders(), played)).toBe(0);
  });
  it('tells pale green from green, and counts the two gold brigades apart', () => {
    const bless = card('Bless the Nations', ME, { zone: 'battle', brigade: 'Green' }); // good and evil brigades in play
    expect(x(bless, evil('Pale Green'))).toBe(2);
    // Green and gold are good, and gold is evil too.
    expect(x(bless, evil('Gold'), hero('Gold'))).toBe(3);
  });
  it('does not guess about a Forge card the viewer may not see', () => {
    expect(x(outsiders(), hero('', { hidden: true }))).toBeNull();
  });
});

describe('valueOfX: kinds of card', () => {
  it('counts yours, itself included, but not one you only borrowed', () => {
    const pharisees = card('Disciples of the Pharisees (GoC)', ME);
    const other = evil('Brown', { identifier: 'Pharisee' }, ME);
    expect(x(pharisees, other, evil('Brown', { identifier: 'Pharisee' }), evil('Brown', { identifier: 'Sadducee' }, ME))).toBe(2);
    expect(x(pharisees, { ...other, borrowed: true })).toBe(1);
  });
  it('counts a captured human as a meek Lost Soul, and no longer as a Hero', () => {
    const cast = card('Thrown to the Earth', ME, { zone: 'battle' }); // meek Lost Souls you control
    const multitude = card('Great Multitude (RoJ)', ME); // Heroes in play
    const captive = hero('Blue', { zone: 'land-of-bondage' }, ME);
    const soul = made('Lost Soul', ME, { zone: 'land-of-bondage', specialAbility: '' });
    const able = made('Lost Soul', ME, { zone: 'land-of-bondage', specialAbility: 'Protect Lost Souls.' });
    expect(x(cast, captive, soul, able)).toBe(2);
    expect(x(multitude, captive, hero('Red'))).toBe(2);
  });
  it('is in doubt for a card with a Hero and an evil side', () => {
    expect(x(card('Great Multitude (RoJ)', ME), made('Hero/Evil Character', FOE, { alignment: 'Neutral' }))).toBeNull();
  });
  it('stops at a printed limit', () => {
    const star = card('Star of Bethlehem (GoC)', ME);
    const eight = Array.from({ length: 8 }, () => hero('Blue', { identifier: 'Nativity' }, ME));
    expect(x(star, ...eight)).toBe(6);
  });
});

describe('valueOfX: text it cannot read', () => {
  it('says nothing', () => {
    for (const name of ['Feast of Booths (LoC)', 'Gloria in Excelsis Deo', 'Broken Cisterns', 'Susanna (GoC)', 'King Jehu (FoM)', 'Fires of Abaddon (RoJ)']) {
      expect(x(card(name, ME)), name).toBeNull();
    }
  });
});

describe('withX', () => {
  it('fills in the X and leaves the rest', () => {
    expect(['X', '-X', 'X(7)', '4', ''].map((s) => withX(s, 5))).toEqual(['5', '-5', '5(7)', '4', '']);
    expect(withX('X', undefined)).toBe('X');
  });
});

describe('valueOfX: brigades revealed', () => {
  const hannah = card('Hannah', ME);
  const shown = [evil('Crimson', { zone: 'hand' }), evil('Gold/Black', { zone: 'hand' }), hero('Blue', { zone: 'hand' }),
    made('GE/EE', FOE, { alignment: 'Neutral', brigade: 'Green (Gray)', zone: 'hand' })];
  const see = (source: TableCard, revealed?: TableCard[]) => valueOfX(source, { battle: [], others: [source, ...shown], revealed });

  it('counts the hand that is being shown, and says nothing before', () => {
    expect(see(hannah)).toBeNull();
    expect(see(hannah, [])).toBeNull();
    expect(see(hannah, shown)).toBe(4);
    // Matthew counts every brigade.
    expect(see(card('Matthew the Publican / Matthew (Levi) (GoC)', ME), shown)).toBe(6);
  });
});
