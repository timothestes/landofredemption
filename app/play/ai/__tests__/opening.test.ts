import { describe, expect, it } from 'vitest';
import { newGame } from '@/lib/aiGames/replay';
import { quickMove } from '@/lib/battleRules/ai';
import { advanceTable, settle } from '../offers';
import { newSeed, opensQuietly } from '../opening';

describe('the opening of an Easy game', () => {
  it.each(['K', 'L'] as const)('asks the person nothing before the first turn, with Deck %s', (deck) => {
    for (let n = 0; n < 40; n++) {
      for (const first of [0, 1]) {
        let table = advanceTable(settle(newGame(deck, newSeed(deck, 'easy')), 0), first, 0);
        while (table.state.game.stage === 'draw') {
          expect(table.state.decision!.player).toBe(1);
          table = advanceTable(table, quickMove(table.state, Math.random, 0.35), 0);
        }
      }
    }
  }, 30000);

  it('leaves out a good part of the deals, not most of them', () => {
    const quiet = Array.from({ length: 200 }, (_, seed) => opensQuietly(newGame('K', seed))).filter(Boolean).length;
    expect(quiet).toBeGreaterThan(60);
    expect(quiet).toBeLessThan(160);
  });
});
