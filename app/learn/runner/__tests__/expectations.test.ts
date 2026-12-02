// allOf, not and battleWinning: the expectations lesson 6 (Protect) adds. Played
// on the in-memory table model, like the runner's other tests.

import { describe, expect, it } from 'vitest';
import type { DoStep, Expectation, Lesson, LessonCard, LessonCardType, LessonZone } from '../../lessons/types';
import { flattenExpectations } from '../expectations';
import { findCard, indexCards, isMet, tidyRepairs } from '../lessonRunner';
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

const lesson: Lesson = {
  id: 'expectations',
  learnerSeat: 0,
  firstSeat: 0,
  seats: [
    { displayName: 'You', deck: [ELI, SAMSON, SWORD], handSize: 3 },
    { displayName: 'Opponent', deck: [GOLIATH, PLUS_TWO], handSize: 2 },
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

  it('battleWinning is false with no active battle', async () => {
    const model = createTableModel(lesson);
    expect(met({ type: 'battleWinning', seat: 0 }, model)).toBe(false);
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
});
