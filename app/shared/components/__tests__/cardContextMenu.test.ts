import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { CardContextMenu } from '../CardContextMenu';
import type { GameActions } from '@/app/shared/types/gameActions';
import type { GameCard } from '@/app/goldfish/types';

const card = { instanceId: '1', cardName: 'Caleb', type: 'Hero', zone: 'battle', ownerId: 'player1', counters: [], notes: '', isMeek: false } as unknown as GameCard;
const actions = new Proxy({}, { get: () => () => {} }) as unknown as GameActions;
const noop = () => {};

/** What the menu reads, tags left out. */
const menu = (over: Partial<GameCard>, props: object = {}) =>
  renderToStaticMarkup(createElement(CardContextMenu, { card: { ...card, ...over } as GameCard, x: 0, y: 0, actions, onClose: noop, onEditNote: noop, ...props }))
    .replace(/<[^>]*>/g, '|');
const times = (text: string, word: RegExp) => (text.match(word) ?? []).length;

describe('the marks in a card menu', () => {
  it('says "negated" once, whoever stamped the card', () => {
    const prevention = { word: 'Negated', onNotPrevented: noop };
    for (const text of [
      menu({}),
      menu({ notes: 'Negated' }),
      menu({}, { prevention: { ...prevention, maybe: true } }),
      menu({}, { prevention: { ...prevention, maybe: false, by: 'Enosh' } }),
      menu({}, { prevention: { ...prevention, maybe: true }, onNegate: noop }),
    ]) expect(times(text, /negated?/gi)).toBe(1);
  });

  it('asks when the table is not sure, and names the card when it is', () => {
    expect(menu({}, { prevention: { word: 'Negated', maybe: true, onNotPrevented: noop } })).toMatch(/Negated\?.*Yes.*No/);
    expect(menu({}, { prevention: { word: 'Negated', maybe: false, by: 'Enosh', onNotPrevented: noop } })).toMatch(/✓ .*Negated.* by Enosh/);
  });

  it('offers Paralyzed and Meek on characters in play only', () => {
    expect(menu({})).toMatch(/Paralyzed.*Meek/);
    expect(menu({ type: 'GE' })).not.toMatch(/Paralyzed|Meek/);
    expect(menu({ zone: 'hand' })).not.toMatch(/Negated|Paralyzed|Meek/);
  });
});
