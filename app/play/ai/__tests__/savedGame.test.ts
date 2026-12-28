import { expect, it } from 'vitest';
import { quickMove } from '@/lib/battleRules/ai';
import { createGame, soulsRescuedBy } from '@/lib/battleRules/game';
import { advanceTable, settle } from '../offers';
import { savedScore } from '../savedGame';

it('a game read back from storage plays on exactly the same', () => {
  let table = settle(createGame({ seed: 5 }), 0);
  let copy = table;
  for (let i = 0; table.state.decision; i++) {
    const move = quickMove(table.state, () => 0.5, 0);
    table = advanceTable(table, move, 0);
    copy = advanceTable(JSON.parse(JSON.stringify(copy)), move, 0);
    if (i % 10 === 0) expect(copy.state.log).toEqual(table.state.log);
  }
  expect(copy.state.log).toEqual(table.state.log);
  expect(copy.state.game.winner).toBe(table.state.game.winner);
}, 30000);

it('the score on the Play page is the score of the game', () => {
  let table = settle(createGame({ seed: 5 }), 0);
  while (table.state.decision) table = advanceTable(table, quickMove(table.state, () => 0.5, 0), 0);
  const score = savedScore({ deck: 'K', seed: 5, level: 'easy', table });
  expect(score).toEqual([soulsRescuedBy(table.state, 0), soulsRescuedBy(table.state, 1)]);
  expect(Math.max(...score)).toBeGreaterThan(0);
}, 30000);
