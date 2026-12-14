import { describe, it, expect } from 'vitest';
import { cardEnteringAlone } from '../cardEnterPlayPromptCore';

const woes = (zone: string) => ({ instanceId: 'woes', cardName: 'Three Woes (RoJ)', zone });
const moses = (zone: string) => ({ instanceId: 'moses', cardName: 'Moses', zone });
const before = (zones: Record<string, string>) => new Map(Object.entries(zones));

describe('cardEnteringAlone', () => {
  it('returns a card played on its own', () => {
    const prev = before({ woes: 'hand', moses: 'hand' });
    expect(cardEnteringAlone(prev, [woes('territory'), moses('hand')])).toEqual(woes('territory'));
  });

  it('returns nothing when another card enters play with it', () => {
    const prev = before({ woes: 'hand', moses: 'reserve' });
    expect(cardEnteringAlone(prev, [woes('territory'), moses('territory')])).toBeUndefined();
  });

  it('counts a card entering a different play zone in the same move', () => {
    const prev = before({ woes: 'hand', moses: 'hand' });
    expect(cardEnteringAlone(prev, [woes('territory'), moses('land-of-bondage')])).toBeUndefined();
  });

  it('ignores cards that only move around outside play, or were already in play', () => {
    const prev = before({ woes: 'discard', moses: 'territory', other: 'deck' });
    const other = { instanceId: 'other', cardName: 'Eli', zone: 'hand' };
    expect(cardEnteringAlone(prev, [woes('territory'), moses('land-of-redemption'), other])).toEqual(
      woes('territory'),
    );
  });

  it('returns nothing for a card coming straight from the deck', () => {
    expect(cardEnteringAlone(before({ woes: 'deck' }), [woes('territory')])).toBeUndefined();
  });
});
