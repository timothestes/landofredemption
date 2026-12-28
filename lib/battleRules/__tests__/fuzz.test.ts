import { describe, expect, it } from 'vitest';
import { abilityOf } from '../abilities';
import { STARTER_CARDS } from '../cards';
import { createBattle, defOf, play, type BattleState, type SideSetup } from '../engine';

function random(seed: number) {
  let a = seed;
  return () => {
    a = (a * 1664525 + 1013904223) >>> 0;
    return a / 4294967296;
  };
}

function deal(deck: 'K' | 'L', next: () => number): SideSetup {
  const names = STARTER_CARDS.filter((c) => c.deck === deck).map((c) => `${c.name}|${c.deck}`);
  for (let i = names.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [names[i], names[j]] = [names[j], names[i]];
  }
  const kind = (n: string) => STARTER_CARDS.find((c) => `${c.name}|${c.deck}` === n)!.kind;
  const souls = names.filter((n) => kind(n) === 'lostSoul');
  const rest = names.filter((n) => kind(n) !== 'lostSoul');
  const standing = rest.filter((n) => ['hero', 'evilCharacter', 'fortress', 'artifact'].includes(kind(n)));
  const territory = standing.slice(0, 7);
  const others = rest.filter((n) => !territory.includes(n));
  return {
    territory,
    bondage: souls.slice(0, 2),
    hand: others.slice(0, 10),
    reserve: others.slice(10, 16),
    discard: others.slice(16, 20),
    deck: [...others.slice(20), ...souls.slice(2)].sort(() => next() - 0.5),
  };
}

function check(s: BattleState) {
  for (const owner of [0, 1] as const) {
    const inDeck = s.cards.filter((c) => c.owner === owner && c.zone === 'deck').map((c) => c.id).sort((a, b) => a - b);
    expect([...s.decks[owner]].sort((a, b) => a - b)).toEqual(inDeck);
  }
  // Dominants cannot be negated, not even by "Negate a card."
  expect(s.cards.filter((c) => defOf(c).kind === 'dominant' && c.negatedBy.length > 0)).toEqual([]);
}

describe('random battles', () => {
  it('knows every ability in both decks', () => {
    expect(STARTER_CARDS).toHaveLength(112);
    for (const c of STARTER_CARDS) expect(() => abilityOf(c.text), c.name).not.toThrow();
  });

  it('always reach an end, with every card in exactly one place', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const next = random(seed);
      const [a, d] = seed % 2 ? (['K', 'L'] as const) : (['L', 'K'] as const);
      const setup = deal(a, next);
      if (!setup.territory!.some((n) => STARTER_CARDS.find((c) => `${c.name}|${c.deck}` === n)!.kind === 'hero')) continue;
      let s = createBattle(setup, deal(d, next), seed);
      let moves = 0;
      while (s.decision) {
        expect(s.decision.options.length, `seed ${seed}`).toBeGreaterThan(0);
        const before = moves % 10 === 0 ? JSON.stringify(s) : '';
        const after = play(s, Math.floor(next() * s.decision.options.length));
        // Playing a move never changes the state it was played from.
        if (before) expect(JSON.stringify(s)).toBe(before);
        s = after;
        check(s);
        expect(++moves, `seed ${seed}`).toBeLessThan(300);
      }
      expect(s.outcome, `seed ${seed}`).toBeDefined();
      expect(s.cards.some((c) => c.zone === 'battle'), `seed ${seed}`).toBe(false);
    }
  }, 30000);
});
