import { describe, expect, it } from 'vitest';
import { chooseMove, imagine, quickMove } from '../ai';
import { createBattle, handOf, type BattleState, type Player } from '../engine';
import { createGame, playGameInPlace, type GameState } from '../game';
import { choose } from './helpers';

function random(seed: number) {
  let a = seed;
  return () => ((a = (Math.imul(a, 1664525) + 1013904223) >>> 0) / 4294967296);
}

/** A game some way in, with the first player to choose. */
function midGame(seed: number): GameState {
  const next = random(seed);
  const s = createGame({ seed });
  while (s.decision && (s.game.turn < 5 || s.decision.player !== 0 || s.decision.options.length < 2)) playGameInPlace(s, quickMove(s, next));
  return s;
}

const names = (s: GameState, owner: Player, zones: string[]) =>
  s.cards.filter((c) => c.owner === owner && zones.includes(c.zone)).map((c) => c.name);

describe('the AI', () => {
  it('imagines the hidden cards instead of looking at them', () => {
    let changed = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const s = midGame(seed);
      const before = JSON.stringify(s);
      const world = imagine(s, 0, random(seed));
      expect(JSON.stringify(s)).toBe(before);
      // Everything it can see is as it was.
      const open = ['territory', 'battle', 'discard', 'bondage', 'redeemed', 'reserve'];
      expect(names(world, 1, open)).toEqual(names(s, 1, open));
      expect(names(world, 0, [...open, 'hand', 'pile'])).toEqual(names(s, 0, [...open, 'hand', 'pile']));
      // The hidden cards are the same ones, dealt differently.
      const hidden = ['hand', 'deck', 'pile'];
      expect(names(world, 1, hidden).sort()).toEqual(names(s, 1, hidden).sort());
      expect(handOf(world, 1).some((c) => c.name.startsWith('Lost Soul'))).toBe(false);
      if (names(world, 1, ['hand']).join() !== names(s, 1, ['hand']).join()) changed++;
    }
    expect(changed).toBeGreaterThan(15);
  });

  it('remembers the cards in the other hand that it has been shown, and no others', () => {
    const start = createBattle(
      { hand: ['Hannah', 'Evade', 'Moshe'], deck: ['Abigail', 'Burning Bush', 'Gad, David\'s Chosen'], bondage: [] },
      { hand: ['Philistine Archer', 'Quaking with Fear', 'Displeased Philistines'], deck: ['King Achish', 'Ruthless', 'Taunting the Lord'] },
    );
    const known = (s: BattleState, owner: Player) => handOf(s, owner).filter((c) => c.shown).map((c) => c.name);
    expect(known(start, 1)).toEqual([]);
    const s = choose(start, 'Attack with Hannah', 'Look at opponent’s hand', 'Do nothing');
    expect(known(s, 1)).toEqual(['Philistine Archer', 'Quaking with Fear', 'Displeased Philistines']);
    expect(known(s, 0)).toEqual([]);
    for (let seed = 1; seed <= 20; seed++) {
      const world = imagine({ ...s, game: createGame().game }, 0, random(seed));
      expect(names(world, 1, ['hand'])).toEqual(names(s as GameState, 1, ['hand']));
    }
  });

  it('decides exactly the same whatever the other player really holds', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const s = midGame(seed);
      // The same table, with the cards it cannot see really dealt differently.
      const swapped = imagine(s, 0, random(seed + 100));
      swapped.random = s.random;
      const think = (state: GameState) => {
        const next = random(7);
        return [imagine(state, 0, random(5)).cards.map((c) => c.name), chooseMove(state, { playouts: 40, random: next }), next()];
      };
      expect(think(swapped)).toEqual(think(s));
    }
  });

  it('takes the winning Lost Soul when it can', () => {
    for (let seed = 1, found = 0; found < 3; seed++) {
      const next = random(seed);
      const s = createGame({ seed });
      while (s.decision) {
        const win = s.decision.kind === 'dominant'
          ? s.decision.options.findIndex((o) => s.cards[o.cards[0]]?.name === 'Son of God') : -1;
        const mine = s.cards.filter((c) => c.zone === 'redeemed' && c.side === s.decision!.player).length;
        if (win >= 0 && mine === 4) {
          expect(chooseMove(s, { playouts: 60, random: next })).toBe(win);
          found++;
          break;
        }
        // Hold Son of God back until then.
        playGameInPlace(s, win >= 0 ? s.decision.options.length - 1 : quickMove(s, next));
      }
    }
  });

  it('nearly always negates a card that would clear its side', () => {
    let asked = 0;
    let negated = 0;
    for (let seed = 1; asked < 10; seed++) {
      const next = random(seed);
      const s = createGame({ seed });
      while (s.decision && asked < 10) {
        if (s.decision.kind === 'specialInitiative' && s.decision.options.length > 1) {
          asked++;
          if (s.decision.options[chooseMove(s, { playouts: 60, random: next })].cards.length > 0) negated++;
        }
        playGameInPlace(s, quickMove(s, next));
      }
    }
    expect(negated).toBeGreaterThanOrEqual(9);
  });

  it('beats random moves', () => {
    let wins = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const next = random(seed);
      const me = (seed % 2) as Player;
      const s = createGame({ seed });
      while (s.decision) {
        const i = s.decision.player === me ? chooseMove(s, { playouts: 30, random: next }) : Math.floor(next() * s.decision.options.length);
        playGameInPlace(s, i);
      }
      if (s.game.winner === me) wins++;
    }
    expect(wins).toBeGreaterThanOrEqual(5);
  }, 60_000);
});
