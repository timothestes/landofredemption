import { expect, it } from 'vitest';
import { quickMove } from '@/lib/battleRules/ai';
import { createGame } from '@/lib/battleRules/game';
import { advanceTable, settle } from '../offers';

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
