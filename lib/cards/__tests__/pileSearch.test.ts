import { describe, it, expect } from 'vitest';
import { getAbilitiesForCard } from '../cardAbilities';
import { findCard } from '../lookup';
import { whereFoundItems } from '../pileSearch';

const justin = getAbilitiesForCard('Justin Martyr (RoJ)');
const pile = (...names: string[]) => names.map((n) => {
  const card = findCard(n);
  if (!card) throw new Error(`no card ${n}`);
  return card;
});
const LAMB = 'Blood of the Lamb (RoJ)';
const WORD = 'Word of Their Testimony';
/** The lines the menu shows; a dimmed one starts with "-". */
const menu = (piles: Parameters<typeof whereFoundItems>[1]) =>
  [...whereFoundItems(justin, piles).values()].flatMap((i) => (i === 'hidden' ? [] : [`${i.disabled ? '- ' : ''}${i.label}`]));

describe('Justin Martyr is offered only the piles that hold his cards', () => {
  it('one copy: only the pile it is in', () => {
    expect(menu({ deck: pile(LAMB), reserve: pile('Moses (CoW)'), discard: [] })).toEqual(['Search deck for Blood of the Lamb…']);
    expect(menu({ reserve: pile('Blood of the Lamb [EoT]') })).toEqual(['Search Reserve for Blood of the Lamb…']);
    expect(menu({ discard: pile(LAMB, 'Polycarp (RoJ)') })).toEqual(['Search discard pile for Blood of the Lamb…']);
  });

  it('copies in several piles: one item each, naming what is there', () => {
    expect(menu({ deck: pile(LAMB, WORD), reserve: pile(WORD), discard: pile(LAMB, 'Stephen (Ap)') })).toEqual([
      'Search deck for Blood of the Lamb or Word of Their Testimony…',
      'Search Reserve for Word of Their Testimony…',
      'Search discard pile for Blood of the Lamb…',
    ]);
  });

  it('a discard pile with no martyr is dimmed and says why', () => {
    expect(menu({ deck: pile(LAMB), discard: pile(LAMB) })).toEqual([
      'Search deck for Blood of the Lamb…',
      '- Search discard pile for Blood of the Lamb (needs a martyr there)',
    ]);
  });

  it('nowhere: one dimmed line', () => {
    expect(menu({ deck: [], reserve: [], discard: [] })).toEqual(['- No Blood of the Lamb or Word of Their Testimony to search for']);
  });

  it('leaves every other ability alone', () => {
    expect(whereFoundItems(getAbilitiesForCard('The Second Coming'), {}).size).toBe(0);
  });
});
