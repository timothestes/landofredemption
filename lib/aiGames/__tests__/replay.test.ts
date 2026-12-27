import { describe, expect, it } from 'vitest';
import { quickMove } from '@/lib/battleRules/ai';
import { playGame } from '@/lib/battleRules/game';
import { newGame, readFinishedGame, replay, type FinishedGame } from '../replay';

const ID = '3f0a1c52-7a5e-4d0b-9c1e-0d9c6a1f2b3c';

function played(seed: number, most = Infinity) {
  let s = newGame('L', seed);
  let r = seed;
  const random = () => ((r = (r * 16807) % 2147483647) / 2147483647);
  while (s.decision && s.game.moves!.length < most) s = playGame(s, quickMove(s, random));
  const game: FinishedGame = { id: ID, deck: 'L', level: 'normal', seed, moves: s.game.moves!, conceded: false };
  return { s, game };
}

describe('a finished game against the computer', () => {
  it('plays again to the same end', () => {
    for (const seed of [3, 4, 5]) {
      const { s, game } = played(seed);
      const again = replay(JSON.parse(JSON.stringify(game)))!;
      expect(again.log).toEqual(s.log);
      expect(again.winner).toBe(s.game.winner === 0 ? 'person' : s.game.winner === 1 ? 'computer' : 'tie');
    }
  });

  it('is not accepted without its end, unless the person conceded', () => {
    const { game } = played(3, 40);
    expect(replay(game)).toBeNull();
    expect(replay({ ...game, conceded: true })?.winner).toBe('computer');
    expect(replay({ ...played(3).game, conceded: true })).toBeNull();
  });

  it('is not accepted with moves that are not there', () => {
    expect(replay({ ...played(3).game, moves: [999] })).toBeNull();
    const { game } = played(3);
    expect(readFinishedGame(game)).toEqual(game);
    for (const bad of [null, 'x', { ...game, id: 'x' }, { ...game, deck: 'M' }, { ...game, moves: [-1] }, { ...game, moves: Array(5001).fill(0) }, { ...game, seed: 1.5 }]) {
      expect(readFinishedGame(bad)).toBeNull();
    }
  });
});
