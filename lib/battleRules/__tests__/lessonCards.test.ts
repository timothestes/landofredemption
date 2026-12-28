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

// Lesson 10's plan, Mass banding. These three are in the Forge and not yet in
// the lessons' card data: numbers and words as the plan quotes them.
const card = (name: string, type: string, brigade: string, strength: string, toughness: string, specialAbility: string, identifier = '') => ({
  name, type, brigade, strength, toughness, specialAbility, identifier, class: '', reference: 'Judges 1:1', imgFile: '',
  alignment: type === 'EE' || type === 'Evil Character' ? 'Evil' : 'Good',
});

describe('lesson 10’s two battles', () => {
  addLessonCards([
    card('As One Man', 'GE', 'Good Gold', '2', '2', 'Hero may band to up to 3 Judges.'),
    card('King Achish', 'Evil Character', 'Black', '8', '7', 'Withdraw all but one hero in battle.', 'Philistine'),
    card('Jair', 'Hero', 'Good Gold', '5', '4', 'STAR: Draw 1.\nHERO: May band to a Judge.', 'Judge'),
  ]);

  const HANNAH = 'Hannah, Mother of Samuel|B';
  const [JEPHTHAH, GIDEON, ELI] = ['Jephthah, the Rash', 'Gideon', 'Eli'];

  it.each([
    [[JEPHTHAH], 11, 8, 'defender'],
    [[GIDEON], 10, 10, 'defender'],
    [[ELI], 12, 12, 'mutual destruction'],
    [[JEPHTHAH, GIDEON], 17, 14, 'attacker'],
    [[JEPHTHAH, ELI], 19, 16, 'attacker'],
    [[GIDEON, ELI], 18, 18, 'attacker'],
    [[JEPHTHAH, GIDEON, ELI], 25, 22, 'attacker'],
  ] as const)('Hannah with %j is %i / %i against Goliath: %s', (judges, strength, toughness, winner) => {
    let s = choose(
      createBattle({ territory: [HANNAH, `${JEPHTHAH}|B`, `${GIDEON}|B`], hand: [`${ELI}|B`, 'As One Man|B'] }, { territory: ['Goliath|B'], bondage: [SOUL] }),
      'Attack with Hannah', 'Block with Goliath', 'Play As One Man', ...judges.map((j) => `Band to ${j}`),
    );
    if (judges.length < 3) s = choose(s, 'That is all');
    expect(numbersOf(s, 0)).toEqual({ strength, toughness });
    while (s.phase !== 'done') s = choose(s, 'Pass');
    expect(s.outcome?.winner).toBe(winner);
  });

  /** Deborah bands to Jair, and he to Samson. */
  const bandOfThree = () => choose(
    createBattle({ territory: ['Deborah the Judge|B', 'Jair|B'], hand: ['Samson|B'] }, { hand: ['King Achish|B', 'The Twelve-Fingered Giant|B'], bondage: [SOUL] }),
    'Attack with Deborah', 'Band to Jair', 'Band to Samson',
  );

  it('the band of three is 19 / 18', () => {
    expect(numbersOf(bandOfThree(), 0)).toEqual({ strength: 19, toughness: 18 });
  });

  it('The Twelve-Fingered Giant undoes both bands and beats Deborah', () => {
    const s = choose(bandOfThree(), 'Block with The Twelve-Fingered Giant');
    expect(['Jair', 'Samson', 'Deborah the Judge'].map((n) => zoneOf(s, n))).toEqual(['territory', 'territory', 'battle']);
    expect(choose(s, 'Pass').outcome).toEqual({ winner: 'defender', rescued: false });
  });

  it.each([['Deborah the Judge', 'defender'], ['Jair', 'defender'], ['Samson', 'attacker']])('King Achish leaves %s: %s', (stays, winner) => {
    let s = choose(bandOfThree(), 'Block with King Achish');
    // The player who blocked with him picks (the site owner, 2026-12-28).
    expect(s.decision?.player).toBe(1);
    s = choose(s, `Leave only ${stays}`, 'Pass');
    expect(s.outcome?.winner).toBe(winner);
  });
});
