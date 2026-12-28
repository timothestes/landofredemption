import { describe, expect, it } from 'vitest';
import { quickMove } from '@/lib/battleRules/ai';
import { createGame, playGame, type GameState } from '@/lib/battleRules/game';
import { cardMoves, departures, faceSeen } from '../flights';

/** Every step of some games: the state before, the cards the move used, the state after. */
function* steps(seeds: number[]): Generator<[GameState, number[], GameState]> {
  for (const seed of seeds) {
    let s = createGame({ seed });
    let r = seed;
    const random = () => ((r = (r * 16807) % 2147483647) / 2147483647);
    while (s.decision) {
      const i = quickMove(s, random);
      const next = playGame(s, i);
      yield [s, s.decision.options[i].cards, next];
      s = next;
    }
  }
}

describe('cards flying from place to place', () => {
  it('carries every card that changed places, except the ones the table deals itself', () => {
    let shown = 0;
    for (const [was, used, now] of steps([1, 2, 3, 4])) {
      const moves = cardMoves(was, now, used);
      for (const c of now.cards.filter((x) => x.zone !== 'past')) {
        const from = was.cards[c.id].zone;
        const dealt = from === 'deck' && ['hand', 'discard', 'reserve', 'bondage'].includes(c.zone);
        expect(moves.some((m) => m.card === c.id)).toBe(from !== c.zone && !dealt);
      }
      // The card that was played goes first.
      const first = moves.findIndex((m) => used.includes(m.card));
      expect(first <= 0).toBe(true);
      shown += moves.filter((m) => m.shown).length;
    }
    expect(shown).toBeGreaterThan(0);
  }, 30000);

  it('never shows the face of a card the person may not see', () => {
    for (const [, , now] of steps([5])) {
      for (const c of now.cards.filter((x) => x.owner === 1)) {
        if (['hand', 'reserve', 'pile', 'deck'].includes(c.zone)) expect(faceSeen(now, 0, c.id, c.zone, false)).toBe(false);
        if (['battle', 'territory', 'discard', 'redeemed'].includes(c.zone)) expect(faceSeen(now, 0, c.id, c.zone, false)).toBe(true);
      }
    }
  });

  it('sends a whole battle home in under a second', () => {
    expect(departures(1)).toEqual([0]);
    expect(Math.max(...departures(14))).toBeLessThan(1000);
  });
});
