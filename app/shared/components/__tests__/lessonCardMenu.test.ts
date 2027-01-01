import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { GameCard } from '@/app/shared/types/gameCard';
import { CardContextMenu } from '../CardContextMenu';

const menu = (cardName: string, cardSet: string) =>
  renderToStaticMarkup(
    createElement(CardContextMenu, {
      card: { instanceId: '1', cardName, cardSet, type: 'Hero', zone: 'territory', ownerId: 'player1', counters: [] } as unknown as GameCard,
      x: 0,
      y: 0,
      actions: { executeCardAbility: () => {} } as never,
      onClose: () => {},
      onExchange: () => {},
    }),
  );

describe('the card menu of a teaching card', () => {
  it('leaves out the ability of a printed card with the same name', () => {
    expect(menu('Miriam', 'FF')).toContain('Exchange a card from hand');
    expect(menu('Miriam', 'Lesson')).not.toContain('Exchange a card from hand');
  });

  it("keeps a teaching card's own ability", () => {
    expect(menu('Samuel', 'Lesson')).toContain('Lost Soul');
  });
});
