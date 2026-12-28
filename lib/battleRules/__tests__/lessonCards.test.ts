import { describe, expect, it } from 'vitest';
import generated from '@/app/learn/lessons/beginnings.generated.json';
import { addLessonCards, starterCard, STARTER_CARDS } from '../cards';
import { createBattle, numbersOf } from '../engine';
import { choose, labels, zoneOf } from './helpers';

addLessonCards(generated);
const SOUL = 'Lost Soul "Prisoner" [Isaiah 42:7]|B';

describe('lesson cards in the battle rules', () => {
  it('come from the lessons’ own card data, and stay out of the starter decks', () => {
    expect(starterCard('Boaz|B')).toMatchObject({ kind: 'hero', brigades: ['Good Gold', 'Purple'], good: [6, 6] });
    expect(STARTER_CARDS.some((c) => c.deck === 'B')).toBe(false);
    expect(() => starterCard('Boaz')).toThrow('Not a K or L starter deck card');
  });

  it('Barak borrows a Hero, who can use his own brigade and goes home to his owner', () => {
    let s = createBattle(
      { hand: ['Barak|B', 'Hands Held Up|B'], territory: ['Ehud, the Benjamite|B'] },
      { territory: ['Caleb|B', 'Goliath|B'], bondage: [SOUL] },
    );
    s = choose(s, 'Attack with Barak');
    // Not the learner's own Ehud.
    expect(labels(s)).toEqual(['Band to Caleb from territory', 'Do nothing']);
    s = choose(s, 'Band to Caleb', 'Block with Goliath');
    expect(numbersOf(s, 0)).toEqual({ strength: 13, toughness: 12 });
    s = choose(s, 'Play Hands Held Up', 'Pass');
    expect(s.outcome).toEqual({ winner: 'attacker', rescued: true });
    expect(s.cards.find((c) => c.name === 'Caleb')).toMatchObject({ zone: 'territory', owner: 1, side: 1 });
    expect(zoneOf(s, 'Goliath')).toBe('discard');
  });

  it('Ehud chooses the blocker, and Egyptian Guards send only gold Heroes home', () => {
    let s = createBattle({ hand: ['Ehud, the Benjamite|B'] }, { hand: ['Philistine Charioteers|B'], territory: ['Goliath|B', 'Egyptian Guards|B'], bondage: [SOUL] });
    s = choose(s, 'Attack with Ehud');
    // Only from their territory.
    expect(labels(s)).toEqual(['Choose Goliath to block', 'Choose Egyptian Guards to block']);
    s = choose(s, 'Choose Egyptian Guards');
    expect(s.outcome).toEqual({ winner: 'defender', rescued: false });
    expect(zoneOf(s, 'Ehud, the Benjamite')).toBe('territory');

    const white = choose(createBattle({ hand: ['Caleb|B'] }, { hand: ['Egyptian Guards|B'], bondage: [SOUL] }), 'Attack with Caleb', 'Block with Egyptian Guards');
    expect(zoneOf(white, 'Caleb')).toBe('battle');
  });

  it('Egyptian Spears discards a top card to withdraw a Hero, and No Straw! topdecks him', () => {
    const block = (card: string) => choose(
      createBattle({ hand: ['Moses|B'], deck: ['Bezalel|B', 'Aholiab|B'] }, { hand: ["Pharaoh's Butler|B", card], bondage: [SOUL] }),
      'Attack with Moses', 'Block with Pharaoh', 'Play',
    );
    const spears = block('Egyptian Spears|B');
    expect(zoneOf(spears, 'Moses')).toBe('territory');
    expect(zoneOf(spears, 'Bezalel')).toBe('discard');
    const straw = block('No Straw!|B');
    expect(straw.cards[straw.decks[0][0]].name).toBe('Moses');
    expect(straw.outcome).toEqual({ winner: 'defender', rescued: false });
  });

  it('Philistine Charioteers are safe from good abilities only while an evil weapon is in battle', () => {
    // Samuel's Edict: "Discard an evil card."
    const edict = (blocker: string, ...first: string[]) => choose(
      createBattle({ hand: ['Samuel, the Anointer|K', "Samuel's Edict|K"] }, { territory: [blocker], bondage: [SOUL] }),
      'Attack with Samuel', 'Block with Philistine Charioteers', ...first, "Play Samuel's Edict",
    );
    expect(zoneOf(edict('Philistine Charioteers|B'), 'Philistine Charioteers')).toBe('discard');
    const armed = edict("Philistine Charioteers|B + Goliath's Spear|L", 'Do nothing');
    expect(zoneOf(armed, "Goliath's Spear")).toBe('discard');
    expect(zoneOf(armed, 'Philistine Charioteers')).not.toBe('discard');
  });
});
