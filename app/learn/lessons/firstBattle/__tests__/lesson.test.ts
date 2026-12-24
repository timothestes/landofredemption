import { describe, expect, it } from 'vitest';
import { getAbilitiesForCard } from '@/lib/cards/cardAbilities';
import { LESSON_ABILITY_CARDS } from '@/app/learn/lessons/lessonAbilityCards';
import { scriptAt } from '../../../runner/lessonRunner';
import { LINE_ICONS, type Bubble, type CardRef, type LessonTarget, type Step } from '../../types';
import { ALL_LESSON_CARDS, toDeckData } from '../../cards';
import { firstBattleGameSetup, firstBattleLesson as lesson } from '../lesson';

const decks = lesson.seats.map((s) => s.deck);
// This lesson's own cards: the ones in its two decks, once each. Another
// lesson's cards are in the same generated file and are not this test's
// business (what holds for every card is in lessons/__tests__/cards.test.ts).
const cards = [...new Set(decks.flat())];

function bubblesOf(step: Step): Bubble[] {
  if (step.kind === 'say') return step.bubbles;
  return step.kind !== 'branch' && step.kind !== 'rewind' && step.bubble ? [step.bubble] : [];
}

/** Every line the learner can be shown. */
function linesOf(step: Step): string[] {
  const lines = bubblesOf(step).map((b) => b.text);
  if (step.kind === 'do') lines.push(...step.notThatOne);
  if (step.kind === 'complete') lines.push(...step.learned, step.note);
  return lines;
}

function refsOf(step: Step): CardRef[] {
  const refs: CardRef[] = [];
  const target = (t: LessonTarget | undefined) => {
    if (t && (t.kind === 'card' || t.kind === 'cardPart')) refs.push(t.card);
    if (t && t.kind === 'cards') refs.push(...t.cards);
  };
  bubblesOf(step).forEach((b) => {
    target(b.pointAt);
    if (b.preview) refs.push(b.preview);
  });
  if (step.kind === 'do') {
    for (const m of step.allow.moves ?? []) refs.push(m.card);
    for (const e of step.expect) if (e.type === 'cardInZone' || e.type === 'cardInBattle') refs.push(e.card);
  }
  if (step.kind === 'opponent') {
    for (const a of step.actions) {
      if (a.type === 'playToTerritory' || a.type === 'discard') refs.push(a.card);
      if (a.type === 'attack') refs.push(a.hero);
      if (a.type === 'block') refs.push(a.character);
      if (a.type === 'playEnhancement') refs.push(a.card, a.on);
      if (a.type === 'chooseSoul') refs.push(a.soul);
    }
  }
  return refs;
}

describe('first-battle lesson: its cards', () => {
  it('are 47 teaching cards, each with its own name', () => {
    expect(cards).toHaveLength(47);
    for (const c of cards) expect(ALL_LESSON_CARDS, c.name).toContain(c);
    expect(new Set(cards.map((c) => c.name)).size).toBe(cards.length);
  });

  // The card data is generated, so an edit in the Forge can change a number
  // under a line Tim says. These are the numbers and colours his lines quote.
  it('still have the numbers and brigades Tim reads out', () => {
    const numbers = (name: string) => {
      const c = cards.find((x) => x.name === name)!;
      return `${c.strength}/${c.toughness}`;
    };
    expect(numbers('Tola')).toBe('6/4');
    expect(numbers('Samson')).toBe('10/10');
    expect(numbers('Strength')).toBe('4/4');
    expect(numbers('Honey from a Lion')).toBe('2/2');
    expect(numbers('Egyptian Charioteers')).toBe('6/8');
    expect(numbers('Asahel')).toBe('4/5');
    expect(numbers('Goliath')).toBe('12/12');
    expect(numbers('Come and Fight')).toBe('3/3');
    expect(numbers('Abishai')).toBe('8/8');
    expect(numbers("Pharaoh's Horsemen")).toBe('7/6');
    expect(numbers('Tall Egyptian')).toBe('9/9');
    expect(numbers('Philistine Governors')).toBe('2/4');
    expect(numbers('No Blacksmiths in Israel')).toBe('4/2');
    expect(numbers('The Twelve-Fingered Giant')).toBe('6/12');
    expect(numbers('Ruthless')).toBe('3/3');
    expect(numbers('Royal Parade')).toBe('3/3');
    expect(numbers("Ishbibenob's Spear")).toBe('5/0');
    const brigade = (name: string) => cards.find((x) => x.name === name)!.brigade;
    expect(brigade('Strength')).toBe(brigade('Samson'));
    expect(brigade('Honey from a Lion')).toBe(brigade('Samson'));
    expect(brigade("Ehud's Dagger")).toBe(brigade('Samson'));
    expect(brigade('Samson')).toMatch(/gold/i);
    expect(brigade('Tola')).toMatch(/gold/i);
    expect(cards.find((x) => x.name === 'Tola')!.type).toBe('Hero');
    expect(brigade('Come and Fight')).toBe(brigade('Goliath'));
    expect(brigade('No Blacksmiths in Israel')).toBe(brigade('Philistine Governors'));
    expect(brigade('Goliath')).toMatch(/black/i);
    expect(brigade("Ishbibenob's Spear")).toBe(brigade('Philistine Governors'));
    expect(brigade('Ruthless')).toBe(brigade("Pharaoh's Horsemen"));
    expect(brigade('Ruthless')).toMatch(/pale green/i);
    expect(brigade('Royal Parade')).toBe(brigade('Abishai'));
    expect(brigade('Royal Parade')).toMatch(/purple/i);
    expect(cards.find((x) => x.name === 'Son of God')!.type).toBe('Dominant');
  });

  // The same goes for the special abilities he reads out or leans on.
  it('still have the special abilities Tim reads out', () => {
    const ability = (name: string) => cards.find((x) => x.name === name)!.ability;
    expect(ability('Tola')).toBe('Draw 2 cards.');
    expect(ability("Pharaoh's Horsemen")).toBe('Draw 2 cards.');
    expect(ability("Ehud's Dagger")).toBe('Discard an evil character.');
    expect(ability('Egyptian Charioteers')).not.toBe('');
    // The cards whose battles he explains by numbers alone.
    for (const name of ['Samson', 'Goliath', 'Asahel', 'Abishai', 'Tall Egyptian', 'Philistine Governors',
      'Strength', 'Honey from a Lion', 'Come and Fight', 'No Blacksmiths in Israel', "Pharaoh's Butler",
      'Ruthless', 'Royal Parade', "Ishbibenob's Spear"]) {
      expect(ability(name), name).toBe('');
    }
  });

  // Samuel's menu has his search of the opponent's deck (lesson 5); this
  // lesson's gate never opens his menu.
  it('have no right-click abilities registered under their names, but the ones a later lesson uses', () => {
    for (const c of cards) {
      if (LESSON_ABILITY_CARDS.includes(c.name)) continue;
      expect(getAbilitiesForCard(c.name), c.name).toEqual([]);
    }
  });

  it('include six Lost Souls', () => {
    expect(cards.filter((c) => c.type === 'Lost Soul')).toHaveLength(6);
  });
});

describe('first-battle lesson: the decks', () => {
  it('name each card once per seat', () => {
    for (const deck of decks) expect(new Set(deck.map((c) => c.name)).size).toBe(deck.length);
  });

  it('hold the Lost Souls the game needs: five for the learner to rescue, three for the opponent to go after', () => {
    expect(decks[lesson.learnerSeat].filter((c) => c.type === 'Lost Soul')).toHaveLength(3);
    expect(decks[lesson.learnerSeat === 0 ? 1 : 0].filter((c) => c.type === 'Lost Soul')).toHaveLength(5);
  });

  it('deal a full hand of eight to both seats', () => {
    expect(lesson.seats.map((s) => s.handSize)).toEqual([8, 8]);
  });

  it('turn into the deck JSON the game server deals from, in dealt order', () => {
    const fields = [
      'cardName', 'cardSet', 'cardImgFile', 'cardType', 'brigade', 'strength', 'toughness',
      'alignment', 'identifier', 'reference', 'specialAbility', 'isReserve',
    ];
    lesson.seats.forEach((seat) => {
      const rows = JSON.parse(toDeckData(seat.deck));
      expect(rows.map((r: { cardName: string }) => r.cardName)).toEqual(seat.deck.map((c) => c.name));
      for (const row of rows) {
        expect(Object.keys(row).sort()).toEqual([...fields].sort());
        expect(row.isReserve).toBe(false);
        expect(row.cardSet).toBe('Lesson');
      }
    });
    expect(JSON.parse(toDeckData(decks[0]))[2]).toEqual({
      cardName: 'Samson', cardSet: 'Lesson', cardImgFile: '/learn/cards/samson.jpg', cardType: 'Hero',
      brigade: 'Good Gold', strength: '10', toughness: '10', alignment: 'Good', identifier: 'Judge',
      reference: 'Judges 14:5-6', specialAbility: '', isReserve: false,
    });
  });

  it('fit the caps create_lesson_game puts on a visitor\'s game', () => {
    const setup = firstBattleGameSetup();
    expect(setup.lessonId.length).toBeLessThanOrEqual(40);
    for (const data of [setup.deckDataLearner, setup.deckDataOpponent]) {
      expect(JSON.parse(data).length).toBeLessThanOrEqual(40);
      expect(new TextEncoder().encode(data).length).toBeLessThanOrEqual(40 * 1024);
    }
    expect(setup.handSizeLearner).toBeLessThanOrEqual(16);
    expect(setup.handSizeOpponent).toBeLessThanOrEqual(16);
    expect(setup.firstSeat).toBe(lesson.learnerSeat);
  });

  it('never run out: every draw the script makes is a full one, with cards to spare', () => {
    const end = scriptAt(lesson, lesson.steps.length);
    expect(end.decks[0].length).toBeGreaterThan(0);
    expect(end.decks[1].length).toBeGreaterThan(0);
  });
});

describe('first-battle lesson: the steps', () => {
  it('have unique ids and end on the completion screen', () => {
    const ids = lesson.steps.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(lesson.steps.filter((s) => s.kind === 'complete')).toHaveLength(1);
    expect(lesson.steps[lesson.steps.length - 1].kind).toBe('complete');
  });

  it('refer only to cards in that seat\'s deck', () => {
    for (const step of lesson.steps) {
      for (const ref of refsOf(step)) {
        expect(decks[ref.seat].some((c) => c.name === ref.name), `${step.id}: ${ref.name} (seat ${ref.seat})`).toBe(true);
      }
    }
  });

  it('allow at least one thing in every do step, and expect something', () => {
    for (const step of lesson.steps) {
      if (step.kind !== 'do') continue;
      const allowed = (step.allow.moves ?? []).length + (step.allow.controls ?? []).length;
      expect(allowed, step.id).toBeGreaterThan(0);
      expect(step.expect.length, step.id).toBeGreaterThan(0);
    }
  });

  it('give every do step two or three "not that one" lines', () => {
    for (const step of lesson.steps) {
      if (step.kind !== 'do') continue;
      expect(step.notThatOne.length, step.id).toBeGreaterThanOrEqual(2);
      expect(step.notThatOne.length, step.id).toBeLessThanOrEqual(3);
    }
  });

  // The site owner (2026-11-27): the lesson stops when the opponent has set
  // its characters down, and "pressing next should have it become our turn".
  it('stop for the learner when the opponent plays its characters and before it ends its turn', () => {
    const stops = lesson.steps.flatMap((s) => (s.kind === 'opponent' && s.waitForNext ? [[s.id, s.waitForNext]] : []));
    expect(stops).toEqual([
      ['opp-plays-1', 'after'], ['opp-ends-1', 'before'], ['opp-plays-2', 'after'], ['opp-ends-2', 'before'],
    ]);
    for (const step of lesson.steps) {
      if (step.kind !== 'opponent') continue;
      // A stop needs a line to put its Next button on.
      if (step.waitForNext) expect(step.bubble, step.id).toBeDefined();
      // Every step that ends the opponent's turn waits for Next first, and does nothing else.
      if (step.actions.some((a) => a.type === 'endTurn')) {
        expect(step.waitForNext, step.id).toBe('before');
        expect(step.actions, step.id).toHaveLength(1);
      }
    }
  });

  it('end a turn at most once per step, and only on the right seat\'s turn', () => {
    lesson.steps.forEach((step, i) => {
      const script = scriptAt(lesson, i);
      if (step.kind === 'opponent') {
        expect(step.actions.filter((a) => a.type === 'endTurn').length, step.id).toBeLessThanOrEqual(1);
        // The scripted seat only acts for itself on its own turn, or to
        // answer the learner (block, discard, give up a soul).
        if (step.actions.some((a) => a.type === 'endTurn' || a.type === 'attack' || a.type === 'playToTerritory')) {
          expect(script.turnSeat, step.id).not.toBe(lesson.learnerSeat);
        }
      }
      if (step.kind === 'do' && (step.allow.controls ?? []).includes('end-turn')) {
        expect(script.turnSeat, step.id).toBe(lesson.learnerSeat);
      }
    });
  });
});

describe('first-battle lesson: Tim\'s lines', () => {
  const steps = [...lesson.steps, { id: 'stopped', kind: 'say', bubbles: [lesson.stopped] } as Step];

  // Lines the site owner wrote himself (2026-11-27), kept word for word. Each
  // has a short aside as a third sentence, and may run a little over the cap.
  const OWNERS_LINES = [
    'Samson gave everything and sacrificed himself. How thematic! Put him in your discard pile.',
    'You are losing again, so the initiative is yours. Honey from a Lion is gold too, and adds 2 / 2. You could win the battle yet!',
  ];

  it('are one or two short sentences', () => {
    const all = steps.flatMap(linesOf);
    for (const line of OWNERS_LINES) expect(all).toContain(line);
    for (const step of steps) {
      for (const line of linesOf(step)) {
        const sentences = line.split(/[.!?]+(?:\s|$)/).filter((s) => s.trim() !== '');
        if (!OWNERS_LINES.includes(line)) expect(sentences.length, `${step.id}: ${line}`).toBeLessThanOrEqual(2);
        expect(line.length, `${step.id}: ${line}`).toBeLessThanOrEqual(OWNERS_LINES.includes(line) ? 140 : 125);
      }
    }
  });

  // The site owner (2026-11-27): one number "beats" another, or cannot; it
  // does not "reach" it.
  it('say a number beats another, never that it reaches it', () => {
    for (const step of steps) {
      for (const line of linesOf(step)) expect(line, step.id).not.toMatch(/\breach/i);
    }
  });

  it('name the outcome, not the gesture', () => {
    for (const step of steps) {
      for (const line of linesOf(step)) {
        // "dragon" (the Evil Character icon) is not a gesture.
        expect(line, step.id).not.toMatch(/\b(drag(?!on)|drop|click|tap|press|swipe|hover)/i);
      }
    }
  });

  // The site owner's rule (2026-11-27): a line that refers to a card shows
  // that card in the preview beside the table.
  it('show a card in the preview whenever they name one', () => {
    const names = [...new Set(decks.flat().filter((c) => c.type !== 'Lost Soul').map((c) => c.name))];
    // The short names his lines use for some cards.
    const shortNames = ['Charioteers', 'Horsemen', 'Governors'];
    for (const step of steps) {
      if (step.kind === 'complete') continue;
      const lines = step.kind === 'do'
        ? [step.bubble, ...step.notThatOne.map((text) => ({ ...step.bubble, text }))]
        : bubblesOf(step);
      for (const b of lines) {
        if (![...names, ...shortNames].some((n) => b.text.includes(n))) continue;
        const shown = b.preview ?? (b.pointAt?.kind === 'card' || b.pointAt?.kind === 'cardPart' ? b.pointAt.card : undefined);
        expect(shown, `${step.id}: ${b.text}`).toBeDefined();
      }
    }
  });

  // The site owner approved these words (2026-12-16), each with the part of
  // the card it lights.
  it('take one card apart before the first battle, a part at a time', () => {
    const step = lesson.steps.find((s) => s.id === 'read-card')!;
    const closeUps = bubblesOf(step).flatMap((b) => (b.pointAt?.kind === 'cardPart' ? [[b.pointAt.part, b.text, b.pointAt.card]] : []));
    const tola: CardRef = { seat: lesson.learnerSeat, name: 'Tola' };
    expect(closeUps).toEqual([
      ['whole', "Let's take a closer look at a card. This is Tola.", tola],
      ['icon', `The cross ${LINE_ICONS.hero.char} means he's a Hero.`, tola],
      ['numbers', '6 is his strength, which is how hard he hits. 4 is his toughness, which is how much he can take.', tola],
      ['brigade', "The color of this box is his brigade. Tola's brigade is gold.", tola],
      ['ability', "This is his special ability. Tola's lets you draw 2 cards.", tola],
      ['verse', 'And this is the Bible verse he comes from.', tola],
    ]);
    expect(lesson.steps.indexOf(step)).toBeLessThan(lesson.steps.findIndex((s) => s.kind === 'do'));
  });

  it('use a mood the mascot has frames for', () => {
    for (const step of steps) {
      for (const b of bubblesOf(step)) {
        expect(['happy', 'question', 'surprised', 'sad'], step.id).toContain(b.mood);
      }
    }
  });
});
