import { describe, expect, it } from 'vitest';
import { getAbilitiesForCard } from '@/lib/cards/cardAbilities';
import { scriptAt } from '../../../runner/lessonRunner';
import type { Bubble, CardRef, LessonTarget, Step } from '../../types';
import { FIRST_BATTLE_CARDS, toDeckData } from '../cards';
import { firstBattleGameSetup, firstBattleLesson as lesson } from '../lesson';

const decks = lesson.seats.map((s) => s.deck);

function bubblesOf(step: Step): Bubble[] {
  if (step.kind === 'say') return step.bubbles;
  return step.bubble ? [step.bubble] : [];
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
    if (t && t.kind === 'card') refs.push(t.card);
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
      if (a.type === 'playToTerritory' || a.type === 'discard' || a.type === 'arrange') refs.push(a.card);
      if (a.type === 'attack') refs.push(a.hero);
      if (a.type === 'block') refs.push(a.character);
      if (a.type === 'playEnhancement') refs.push(a.card, a.on);
      if (a.type === 'chooseSoul') refs.push(a.soul);
    }
  }
  return refs;
}

describe('first-battle lesson: the teaching cards', () => {
  it('are marked as lesson cards and point at their own image', () => {
    for (const c of FIRST_BATTLE_CARDS) {
      expect(c.cardSet).toBe('Lesson');
      expect(c.key).toMatch(/^[a-z]+(-[a-z]+)*$/);
      expect(c.cardImgFile).toBe(`/learn/cards/${c.key}.jpg`);
    }
    expect(new Set(FIRST_BATTLE_CARDS.map((c) => c.key)).size).toBe(FIRST_BATTLE_CARDS.length);
    expect(new Set(FIRST_BATTLE_CARDS.map((c) => c.name)).size).toBe(FIRST_BATTLE_CARDS.length);
  });

  it('are the 47 cards of the generated file, with types the table understands', () => {
    expect(FIRST_BATTLE_CARDS).toHaveLength(47);
    for (const c of FIRST_BATTLE_CARDS) {
      expect(['Hero', 'Evil Character', 'GE', 'EE', 'Dominant', 'Lost Soul'], c.name).toContain(c.type);
      expect(['Good', 'Evil', 'Neutral'], c.name).toContain(c.alignment);
    }
  });

  // The card data is generated, so an edit in the Forge can change a number
  // under a line Tim says. These are the numbers and colours his lines quote.
  it('still have the numbers and brigades Tim reads out', () => {
    const numbers = (name: string) => {
      const c = FIRST_BATTLE_CARDS.find((x) => x.name === name)!;
      return `${c.strength}/${c.toughness}`;
    };
    expect(numbers('Samson')).toBe('10/10');
    expect(numbers('Strength')).toBe('4/4');
    expect(numbers('Honey from a Lion')).toBe('2/2');
    expect(numbers('Egyptian Charioteers')).toBe('6/8');
    expect(numbers('Asahel')).toBe('4/4');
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
    const brigade = (name: string) => FIRST_BATTLE_CARDS.find((x) => x.name === name)!.brigade;
    expect(brigade('Strength')).toBe(brigade('Samson'));
    expect(brigade('Honey from a Lion')).toBe(brigade('Samson'));
    expect(brigade("Ehud's Dagger")).toBe(brigade('Samson'));
    expect(brigade('Samson')).toMatch(/gold/i);
    expect(brigade('Come and Fight')).toBe(brigade('Goliath'));
    expect(brigade('No Blacksmiths in Israel')).toBe(brigade('Philistine Governors'));
    expect(brigade('Goliath')).toMatch(/black/i);
    expect(brigade("Ishbibenob's Spear")).toBe(brigade('Philistine Governors'));
    expect(brigade('Ruthless')).toBe(brigade("Pharaoh's Horsemen"));
    expect(brigade('Ruthless')).toMatch(/pale green/i);
    expect(brigade('Royal Parade')).toBe(brigade('Abishai'));
    expect(brigade('Royal Parade')).toMatch(/purple/i);
    expect(FIRST_BATTLE_CARDS.find((x) => x.name === 'Son of God')!.type).toBe('Dominant');
  });

  // The same goes for the special abilities he reads out or leans on.
  it('still have the special abilities Tim reads out', () => {
    const ability = (name: string) => FIRST_BATTLE_CARDS.find((x) => x.name === name)!.ability;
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

  it('have no right-click abilities registered under their names', () => {
    for (const c of FIRST_BATTLE_CARDS) expect(getAbilitiesForCard(c.name), c.name).toEqual([]);
  });

  it('have numbers on every character and enhancement, and none elsewhere', () => {
    for (const c of FIRST_BATTLE_CARDS) {
      const numbered = c.type === 'Hero' || c.type === 'Evil Character' || c.type === 'GE' || c.type === 'EE';
      expect(/^\d+$/.test(c.strength) && /^\d+$/.test(c.toughness), c.name).toBe(numbered);
      expect(c.brigade !== '', c.name).toBe(numbered);
    }
  });

  it('name every Lost Soul so the game server recognises it', () => {
    const souls = FIRST_BATTLE_CARDS.filter((c) => c.type === 'Lost Soul');
    expect(souls).toHaveLength(6);
    for (const c of FIRST_BATTLE_CARDS) {
      expect(c.name.toLowerCase().includes('lost soul'), c.name).toBe(c.type === 'Lost Soul');
    }
  });
});

describe('first-battle lesson: the decks', () => {
  it('use only the teaching cards, each name once per seat', () => {
    for (const deck of decks) {
      for (const c of deck) expect(FIRST_BATTLE_CARDS).toContain(c);
      expect(new Set(deck.map((c) => c.name)).size).toBe(deck.length);
    }
    // Nothing is defined and then left out of both decks.
    for (const c of FIRST_BATTLE_CARDS) expect(decks.some((d) => d.includes(c)), c.name).toBe(true);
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

  it('are one or two short sentences', () => {
    for (const step of steps) {
      for (const line of linesOf(step)) {
        const sentences = line.split(/[.!?]+(?:\s|$)/).filter((s) => s.trim() !== '');
        expect(sentences.length, `${step.id}: ${line}`).toBeLessThanOrEqual(2);
        expect(line.length, `${step.id}: ${line}`).toBeLessThanOrEqual(125);
      }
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
        const shown = b.preview ?? (b.pointAt?.kind === 'card' ? b.pointAt.card : undefined);
        expect(shown, `${step.id}: ${b.text}`).toBeDefined();
      }
    }
  });

  it('use a mood the mascot has frames for', () => {
    for (const step of steps) {
      for (const b of bubblesOf(step)) {
        expect(['happy', 'question', 'surprised', 'sad'], step.id).toContain(b.mood);
      }
    }
  });
});
