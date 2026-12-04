// allOf, not and battleWinning: the expectations lesson 6 (Protect) adds. Played
// on the in-memory table model, like the runner's other tests.

import { describe, expect, it } from 'vitest';
import type { DoStep, Expectation, Lesson, LessonCard, LessonCardType, LessonZone } from '../../lessons/types';
import { enhancementPlace, freeBattleSlot } from '../battleSlots';
import { flattenExpectations, positiveLeaves } from '../expectations';
import { findCard, indexCards, isMet, tidyRepairs, wrongSideRepairs } from '../lessonRunner';
import { createTableModel, type TableModel } from '../tableModel';

const card = (name: string, type: LessonCardType, strength = '', toughness = ''): LessonCard => ({
  key: name.toLowerCase().replace(/[^a-z]+/g, '-'),
  name,
  type,
  brigade: type === 'Hero' ? 'Gold' : 'Black',
  strength,
  toughness,
  alignment: type === 'Hero' ? 'Good' : 'Evil',
  reference: '',
  ability: '',
  identifier: '',
  cardSet: 'Lesson',
  cardImgFile: '',
});

const ELI = card('Eli', 'Hero', '8', '8');
const SAMSON = card('Samson', 'Hero', '10', '10');
const GOLIATH = card('Goliath', 'Evil Character', '9', '10');
const SWORD = card('Plain Sword', 'GE', '', '');
const PLUS_TWO = card('Plus Two', 'EE', '+2', '+2');
const BLANK = card('Blank', 'Evil Character');

const lesson: Lesson = {
  id: 'expectations',
  learnerSeat: 0,
  firstSeat: 0,
  seats: [
    { displayName: 'You', deck: [ELI, SAMSON, SWORD], handSize: 3 },
    { displayName: 'Opponent', deck: [GOLIATH, PLUS_TWO, BLANK], handSize: 3 },
  ],
  stopped: { text: 'Stopped.', mood: 'sad' },
  steps: [],
};

const ref = (seat: 0 | 1, name: string) => ({ seat, name }) as const;
const id = (model: TableModel, seat: 0 | 1, name: string) => findCard(model.snapshot(), ref(seat, name))!.id;

/** Eli (8/8) or Samson (10/10) for the learner against Goliath (9/10), a battle open. */
async function table(mine: LessonCard, opts: { goliath?: boolean } = {}): Promise<TableModel> {
  const model = createTableModel(lesson);
  await model.enterBattle(id(model, 0, mine.name), '0.7', '0.5');
  if (opts.goliath !== false) await model.enterBattle(id(model, 1, 'Goliath'), '0.7', '0.5');
  return model;
}

const cardsOf = (model: TableModel) => indexCards(model.snapshot());

const met = (e: Expectation, model: TableModel) => isMet(e, model.snapshot(), cardsOf(model), lesson);

const inZone = (seat: 0 | 1, name: string, zone: LessonZone): Expectation => ({
  type: 'cardInZone',
  card: ref(seat, name),
  zone,
  seat,
});

describe('allOf and not', () => {
  it('allOf is met only when every part is', async () => {
    const model = await table(ELI);
    const both: Expectation = { type: 'allOf', of: [inZone(0, 'Eli', 'battle'), inZone(1, 'Goliath', 'battle')] };
    const oneMissing: Expectation = { type: 'allOf', of: [inZone(0, 'Eli', 'battle'), inZone(0, 'Samson', 'battle')] };
    expect(met(both, model)).toBe(true);
    expect(met(oneMissing, model)).toBe(false);
  });

  it('not inverts its part', async () => {
    const model = await table(ELI);
    expect(met({ type: 'not', of: inZone(0, 'Samson', 'battle') }, model)).toBe(true);
    expect(met({ type: 'not', of: inZone(0, 'Eli', 'battle') }, model)).toBe(false);
  });
});

describe('battleWinning', () => {
  it('battleWinning: 8/8 against 9/10 is not winning, 10/10 against 9/10 is', async () => {
    const e: Expectation = { type: 'battleWinning', seat: 0 };
    expect(met(e, await table(ELI))).toBe(false);
    expect(met(e, await table(SAMSON))).toBe(true);
  });

  it('battleWinning: the Evil side is winning when it is the stronger one', async () => {
    expect(met({ type: 'battleWinning', seat: 1 }, await table(ELI))).toBe(true);
    expect(met({ type: 'battleWinning', seat: 1 }, await table(SAMSON))).toBe(false);
  });

  it('battleWinning: an enhancement adds to its side', async () => {
    const model = await table(ELI);
    // Eli 8/8 +2/+2 is 10/10 against Goliath 9/10.
    const plusTwo = id(model, 1, 'Plus Two');
    await model.enterBattle(plusTwo, '0.8', '0.5');
    expect(met({ type: 'battleWinning', seat: 1 }, model)).toBe(true);
    expect(met({ type: 'battleWinning', seat: 0 }, model)).toBe(false);
  });

  it('battleWinning: no Evil Character left in battle counts as winning for the Hero side', async () => {
    const model = await table(ELI, { goliath: false });
    expect(met({ type: 'battleWinning', seat: 0 }, model)).toBe(true);
    // The side with nothing in battle is not winning.
    expect(met({ type: 'battleWinning', seat: 1 }, model)).toBe(false);
  });

  it('battleWinning: a character with blank numbers counts as 0/0', async () => {
    const model = createTableModel(lesson);
    await model.enterBattle(id(model, 0, 'Eli'), '0.7', '0.5');
    await model.enterBattle(id(model, 1, 'Blank'), '0.7', '0.5');
    // 8/8 against 0/0: 8 >= 0 and 0 < 8.
    expect(met({ type: 'battleWinning', seat: 0 }, model)).toBe(true);
    // 0/0 against 8/8 is not winning, and a blank is not "unknown".
    expect(met({ type: 'battleWinning', seat: 1 }, model)).toBe(false);
  });

  it('battleWinning is false with no active battle', async () => {
    const model = createTableModel(lesson);
    expect(met({ type: 'battleWinning', seat: 0 }, model)).toBe(false);
  });
});

describe('initiativePassed', () => {
  // Lesson 6's stalemate: the learner, with nothing to play, passes with "Your init".
  it('is met once the seat has passed the initiative to the other', async () => {
    const model = await table(ELI);
    const passed: Expectation = { type: 'initiativePassed', by: 0 };
    expect(met(passed, model)).toBe(false);
    await model.passInitiative(0);
    expect(met(passed, model)).toBe(true);
    expect(met({ type: 'initiativePassed', by: 1 }, model)).toBe(false);
  });
});

describe('flattenExpectations', () => {
  it('flattenExpectations unwraps nested anyOf/allOf/not', () => {
    const a = inZone(0, 'Eli', 'territory');
    const b = inZone(0, 'Samson', 'territory');
    const c: Expectation = { type: 'battleWinning', seat: 0 };
    const nested: Expectation = {
      type: 'anyOf',
      of: [a, { type: 'allOf', of: [b, { type: 'not', of: c }] }],
    };
    expect(flattenExpectations(nested)).toEqual([a, b, c]);
    expect(flattenExpectations(a)).toEqual([a]);
  });
});

describe('repairs read inside the compound expectations', () => {
  it('tidyRepairs places a card named inside an anyOf of allOf', async () => {
    const model = createTableModel(lesson);
    // Samson lies in battle off the row's first place.
    await model.enterBattle(id(model, 0, 'Samson'), '0.9', '0.5');
    const step: DoStep = {
      id: 'protect',
      kind: 'do',
      bubble: { text: 'Go.', mood: 'happy' },
      allow: { moves: [] },
      expect: [
        {
          type: 'anyOf',
          of: [
            { type: 'allOf', of: [{ type: 'cardInBattle', card: ref(0, 'Samson'), side: 0 }] },
            inZone(0, 'Eli', 'battle'),
          ],
        },
      ],
      notThatOne: ['No.'],
    };
    const repairs = tidyRepairs(lesson, step, model.snapshot(), cardsOf(model));
    expect(repairs).toHaveLength(1);
    expect(repairs[0]).toMatchObject({ type: 'returnCard', cardId: id(model, 0, 'Samson'), toZone: 'battle' });
  });

  it('repairs leave a card named only under a not alone', async () => {
    const model = createTableModel(lesson);
    // Samson lies in battle across the middle (the wrong half) and off the row.
    await model.enterBattle(id(model, 0, 'Samson'), '0.2', '0.5');
    const stepWith = (expectation: Expectation): DoStep => ({
      id: 'protect',
      kind: 'do',
      bubble: { text: 'Go.', mood: 'happy' },
      allow: { moves: [] },
      expect: [expectation],
      notThatOne: ['No.'],
    });
    const samson: Expectation = { type: 'cardInBattle', card: ref(0, 'Samson'), side: 0 };
    const args = [model.snapshot(), cardsOf(model)] as const;
    // Wanted in battle: it is slid back to its own half, and tidied.
    expect(wrongSideRepairs(lesson, stepWith(samson), ...args)).toHaveLength(1);
    // Named under a not: nobody wants it there, so nothing touches it.
    const notSamson: Expectation = { type: 'not', of: samson };
    expect(wrongSideRepairs(lesson, stepWith(notSamson), ...args)).toEqual([]);
    expect(tidyRepairs(lesson, stepWith(notSamson), ...args)).toEqual([]);
    expect(tidyRepairs(lesson, stepWith({ type: 'allOf', of: [notSamson] }), ...args)).toEqual([]);
  });
});

describe('tidying two Heroes a step wants in battle together', () => {
  const both: DoStep = {
    id: 'band',
    kind: 'do',
    bubble: { text: 'Go.', mood: 'happy' },
    allow: { moves: [] },
    expect: [{
      type: 'allOf',
      of: [
        { type: 'cardInBattle', card: ref(0, 'Eli'), side: 0 },
        { type: 'cardInBattle', card: ref(0, 'Samson'), side: 0 },
      ],
    }],
    notThatOne: ['No.'],
  };
  const tidy = (model: TableModel) => tidyRepairs(lesson, both, model.snapshot(), cardsOf(model));
  const apply = async (model: TableModel, repairs: ReturnType<typeof tidyRepairs>) => {
    for (const r of repairs) {
      if (r.type !== 'returnCard' || !r.at) throw new Error(`unexpected repair ${JSON.stringify(r)}`);
      await model.moveCard(r.cardId, 'battle', String(r.at.x), String(r.at.y), null);
    }
  };
  const xOf = (model: TableModel, name: string) => parseFloat(model.cards().find((c) => c.id === id(model, 0, name))!.posX);

  it('tidyRepairs leaves a Hero standing in the row alone when the next is dropped on him', async () => {
    // Lesson 6, the band: Eli attacked and stands in the row's first place,
    // with an enhancement on him. Samson is let go of right on top of them.
    const model = createTableModel(lesson);
    const width = model.snapshot().battleCardRelW;
    const eli = freeBattleSlot([], width);
    await model.enterBattle(id(model, 0, 'Eli'), String(eli.x), String(eli.y));
    const sword = enhancementPlace({ id: id(model, 0, 'Eli'), x: eli.x, y: eli.y, character: true }, [], width);
    await model.moveCard(id(model, 0, 'Plain Sword'), 'battle', String(sword.x), String(sword.y), null);
    await model.moveCard(id(model, 0, 'Samson'), 'battle', String(eli.x - 0.007), '0.2543', null);

    const repairs = tidy(model);
    expect(repairs.map((r) => r.type === 'returnCard' && r.cardId)).toEqual([id(model, 0, 'Samson')]);
    await apply(model, repairs);
    // Settled in one pass: nothing more to slide.
    expect(tidy(model)).toEqual([]);
    expect(xOf(model, 'Eli')).toBe(eli.x);
  });

  it('tidyRepairs gives two Heroes let go of together two places', async () => {
    const model = createTableModel(lesson);
    const width = model.snapshot().battleCardRelW || 0.08;
    await model.enterBattle(id(model, 0, 'Eli'), '0.62', '0.3');
    await model.moveCard(id(model, 0, 'Samson'), 'battle', '0.63', '0.31', null);

    await apply(model, tidy(model));
    expect(Math.abs(xOf(model, 'Eli') - xOf(model, 'Samson'))).toBeGreaterThanOrEqual(width);
    expect(tidy(model)).toEqual([]);
  });
});

describe('positiveLeaves', () => {
  it('walks anyOf and allOf and skips not', () => {
    const a = inZone(0, 'Eli', 'territory');
    const b = inZone(0, 'Samson', 'territory');
    const c = inZone(0, 'Eli', 'battle');
    const nested: Expectation = { type: 'anyOf', of: [a, { type: 'allOf', of: [b, { type: 'not', of: c }] }] };
    expect(positiveLeaves(nested)).toEqual([a, b]);
  });
});
