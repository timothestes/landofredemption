import { describe, expect, it } from 'vitest';
import { chooseMove, quickMove } from '@/lib/battleRules/ai';
import { playGame } from '@/lib/battleRules/game';
import { newGame, playedAgain, readFinishedGame, replay, type FinishedGame } from '../replay';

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

  it('starts with a roll, and the higher roll chooses who goes first', () => {
    const wins = [0, 0];
    for (let seed = 1; seed <= 60; seed++) {
      const start = newGame('K', seed);
      const [mine, theirs] = start.game.roll!;
      expect(mine).not.toBe(theirs);
      for (const n of [mine, theirs]) expect(n >= 1 && n <= 20).toBe(true);
      const winner = mine > theirs ? 0 : 1;
      wins[winner]++;
      expect(start.decision).toMatchObject({ kind: 'first', player: winner });
      // Opening hands come first, and Lost Souls wait until it is known who goes first.
      for (const p of [0, 1]) expect(start.cards.filter((c) => c.owner === p && c.zone === 'hand')).toHaveLength(8);
      for (const pick of [0, 1]) {
        const first = pick === 0 ? winner : 1 - winner;
        const s = playedAgain({ id: ID, deck: 'K', level: 'easy', seed, moves: [pick] })!;
        expect(s.active).toBe(first);
        expect(s.game.moves).toEqual([pick]);
        expect(s.game.roll).toEqual(start.game.roll);
        expect(s.log).toContain(`${s.names[winner]} chooses ${pick === 0 ? '' : `${s.names[first].replace('The', 'the')} `}to go first.`);
      }
      // The computer picks at random. The pick is a move like any other, so it is replayed.
      expect([0.2, 0.8].map((r) => chooseMove(start, { random: () => r }))).toEqual([0, 1]);
    }
    expect(Math.min(...wins)).toBeGreaterThan(15);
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
