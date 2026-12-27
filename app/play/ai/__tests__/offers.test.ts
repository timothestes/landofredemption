import { describe, expect, it } from 'vitest';
import { quickMove } from '@/lib/battleRules/ai';
import { createGame, type GameState } from '@/lib/battleRules/game';
import { advanceTable, settle, type Table } from '../offers';

/** A game where the person holds a Dominant, on their own turn, with something to rescue. */
function withDominant(): Table {
  for (let seed = 1; ; seed++) {
    const table = settle(createGame({ seed, first: 0 }), 0);
    if (table.held) return table;
  }
}

describe('Dominant offers', () => {
  it('are folded into a choice the person has anyway', () => {
    const { state, held } = withDominant();
    expect(state.decision).toMatchObject({ player: 0, kind: 'turn' });
    expect(held!.decision).toMatchObject({ player: 0, kind: 'dominant' });
  });

  it('can still be taken from there', () => {
    const { held } = withDominant();
    const { state } = advanceTable({ state: held! }, 0, 0);
    const played = held!.decision!.options[0].cards[0];
    expect(state.cards[played].zone).toBe('discard');
  });

  it('never ask outright outside a battle, and the game always reaches an end', () => {
    for (let seed = 1; seed <= 20; seed++) {
      let a = seed;
      const random = () => ((a = (Math.imul(a, 1664525) + 1013904223) >>> 0) / 4294967296);
      let table = settle(createGame({ seed }), 0);
      let asked = 0;
      for (let s: GameState = table.state; s.decision; s = table.state) {
        if (s.decision.player === 0 && s.decision.kind === 'dominant') {
          asked++;
          expect(s.game.stage).toBe('battle');
        }
        table = advanceTable(table, quickMove(s, random, 0.3), 0);
      }
      expect(table.state.game.winner).toBeDefined();
      expect(asked).toBeLessThan(60);
    }
  });
});
