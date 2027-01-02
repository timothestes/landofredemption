import { describe, expect, it } from 'vitest';
import { chooseMove, hitsNothing, imagine, outlook, quickMove } from '../ai';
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

  /** A battle as a moment in a whole game. */
  const inGame = (s: BattleState): GameState => ({ ...s, game: { ...createGame().game, turn: 6, stage: 'battle' } });

  it('does not spend a card that leaves the battle as lost as it was', () => {
    const s = inGame(choose(
      createBattle(
        { hand: ['Jonathan, the Devoted', 'Abigail', 'Abiathar', 'Lord of Armies', 'David, Giant Slayer', 'Hannah'], deck: ['Evade'] },
        { hand: ['Philistine Charioteers', 'Taunting the Lord'], deck: ['Miriam', 'Moshe', 'Ithamar, Son of Aaron'], bondage: ['Lost Soul [I Samuel 2:23]'] },
      ),
      'Attack with Hannah', 'Do nothing', 'Do nothing', 'No Dominant', 'Block with Philistine Charioteers', 'Play Lord of Armies', 'Band to Jonathan', 'Band to David', 'Band to Abigail',
    ));
    while (s.decision!.kind !== 'initiative') playGameInPlace(s, s.decision!.options.length - 1);
    expect(s.decision!.player).toBe(1);
    expect(s.decision!.options.map((o) => o.label)).toEqual(['Play Taunting the Lord', 'Pass']);
    for (let seed = 1; seed <= 5; seed++) expect(chooseMove(s, { playouts: 100, random: random(seed) })).toBe(1);
  });

  it('knows when an Enhancement can touch nothing of the other player\'s', () => {
    const against = (blocker: string) => {
      const s = choose(createBattle(
        { hand: ['The Israelite Foremen', 'Consecration of Priests'], territory: ['Soldiers at Aphek'], bondage: [] },
        { hand: [blocker] },
      ), 'Attack with The Israelite Foremen', `Block with ${blocker}`);
      return hitsNothing(s, 0, s.cards.find((c) => c.name === 'Consecration of Priests')!);
    };
    // Protected from a lone Hero.
    expect(against('Pharaoh, Ramses II')).toBe(true);
    expect(against('Philistine Archer')).toBe(false);
  });

  it('would rather hold a Covenant or Curse than leave it face up as an Artifact', () => {
    const at = (name: string, zone: 'hand' | 'territory') => {
      const s = createGame({ seed: 1 });
      const card = s.cards.find((c) => c.name === name)!;
      card.zone = zone;
      return outlook(s, card.owner);
    };
    for (const name of ["Goliath's Curse", "Pharaoh's Curse", 'Covenant with Moses', 'Covenant with David']) expect(at(name, 'hand')).toBeGreaterThan(at(name, 'territory'));
    // An Artifact does its work face up.
    expect(at("David's Harp", 'territory')).toBeGreaterThan(at("David's Harp", 'hand') - 0.01);
  });

  it('judges every table, and says the players\' chances add up to one', () => {
    // A card missing from the list of what cards are worth would throw or give NaN.
    for (let seed = 1; seed <= 10; seed++) {
      const next = random(seed);
      const s = createGame({ seed });
      while (s.decision) {
        expect(outlook(s, 0) + outlook(s, 1)).toBeCloseTo(1);
        playGameInPlace(s, quickMove(s, next));
      }
    }
  });

  it('counts the fourth Lost Soul for more than the first', () => {
    const after = (count: number) => {
      const s = createGame({ seed: 1, first: 0 });
      s.cards.filter((c) => c.owner === 1 && c.zone === 'deck').slice(0, count).forEach((c) => Object.assign(c, { zone: 'redeemed', side: 0 }));
      const chance = outlook(s, 0);
      return Math.log(chance / (1 - chance));
    };
    expect(after(4) - after(3)).toBeGreaterThan(after(1) - after(0));
  });

  it('puts a Lost Soul in play that does nothing for the other player, and no Evil Character', () => {
    const s = inGame(choose(
      createBattle(
        { hand: ['Miriam', 'Moshe'], deck: ['Evade'] },
        { deck: ['Lost Soul "Dread" [Exodus 15:16]', 'Lost Soul "Obstinate" [Exodus 33:3]', 'Lost Soul [Exodus 11:5]', 'Lost Soul "Grumbled" [Exodus 15:24]', 'The Murdering Pharaoh'], territory: ['Egyptian Archer'], hand: ['Make Bricks!'] },
      ),
      'Attack with Miriam', 'Do nothing', 'Block with Egyptian Archer', 'Play Moshe',
    ));
    for (let seed = 1; seed <= 5; seed++) {
      const i = chooseMove(s, { playouts: 40, random: random(seed) });
      expect(s.decision!.options[i].label).not.toMatch(/"/);
    }
    playGameInPlace(s, s.decision!.options.findIndex((o) => o.label.includes('Exodus 11:5')));
    expect(s.decision!.options.some((o) => o.label.includes('Murdering Pharaoh'))).toBe(true);
    expect(s.decision!.options[chooseMove(s, { playouts: 40, random: random(1) })].label).toBe('Do nothing');
  });

  it('plans more than one card ahead', () => {
    // Evade is there for an answer to Slain by Levites. Testing one card at a time, it passed here every time.
    const s = inGame(choose(
      createBattle(
        { hand: ["Aaron, Moses' Brother", 'Evade', 'Provisions in the Desert', 'Slain by Levites'], territory: ['The Israelite Foremen'], deck: ['Jethro, Priest of Midian', 'Daughters of Midian', 'The Tribal Elders'] },
        { hand: ['Egyptian Charioteers', 'Make Bricks!', 'Thrown into the Nile'], territory: ['Pharaoh, Ramses II'], deck: ['Subjugating Egyptians', 'Egyptian Archer', 'The Murdering Pharaoh'], bondage: ['Lost Soul [Exodus 11:5]'] },
      ),
      "Attack with Aaron, Moses' Brother", 'Do nothing', 'Block with Egyptian Charioteers',
    ));
    while (s.decision!.kind !== 'initiative') playGameInPlace(s, s.decision!.options.length - 1);
    for (let seed = 1; seed <= 5; seed++) {
      expect(s.decision!.options[chooseMove(s, { playouts: 200, random: random(seed) })].label).toBe('Play Slain by Levites');
    }
  });

  it('usually negates a card that would clear its side', () => {
    let asked = 0;
    let negated = 0;
    for (let seed = 1; asked < 150; seed++) {
      const next = random(seed);
      const s = createGame({ seed });
      while (s.decision && asked < 150) {
        if (s.decision.kind === 'specialInitiative' && s.decision.options.length > 1) {
          asked++;
          if (s.decision.options[chooseMove(s, { playouts: 60, random: next })].cards.length > 0) negated++;
        }
        playGameInPlace(s, quickMove(s, next));
      }
    }
    // About 83 in 100, however long it thinks: some battles are lost or not worth a card.
    expect(negated).toBeGreaterThanOrEqual(115);
  }, 60_000);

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
