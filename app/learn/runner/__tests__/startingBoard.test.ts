// A lesson that begins mid-game (Lesson.start): its board is on the table
// before Tim's first line, the decks are what the deal left, and a reload
// part-way through carries on.

import { describe, expect, it } from 'vitest';
import { LESSONS } from '../../lessons/registry';
import { firstStrikeLesson as lesson } from '../../lessons/firstStrike/lesson';
import type { Lesson } from '../../lessons/types';
import { expectedDeck, findCard, runLesson, soulsRedeemed, startProgress, startingBoardProblems, type LessonProgress } from '../lessonRunner';
import { runOpponentAction, runRepairs } from '../opponentDriver';
import { createTableModel, type TableModel } from '../tableModel';

/** Runs the lesson until it has a line to say. Returns the answers before that. */
async function setUp(model: TableModel, from: LessonProgress = startProgress()) {
  const before = [];
  let progress = from;
  for (let i = 0; i < 20; i++) {
    const out = runLesson(lesson, progress, model.snapshot());
    progress = out.progress;
    if (out.tutor) return { out, before };
    before.push(out);
    if (out.next.kind === 'repair') await runRepairs(out.next.repairs, model);
    else if (out.next.kind === 'setPhase') await runOpponentAction(out.next.action, model);
    else throw new Error(`stuck on ${out.next.kind}`);
  }
  throw new Error('never set up');
}

const boardIsThere = (model: TableModel) => {
  for (const { card, to } of lesson.start!.cards) {
    expect(findCard(model.snapshot(), card), card.name).toMatchObject({ zone: to.zone, ownerSeat: to.seat });
  }
  expect(model.snapshot().phase).toBe(lesson.start!.phase);
};

describe('a lesson that begins mid-game', () => {
  it('puts its board out before the first line, with the gate closed', async () => {
    const model = createTableModel(lesson);
    const { out, before } = await setUp(model);
    expect(before.length).toBeGreaterThan(0);
    for (const b of before) {
      expect(b.status).toBe('loading');
      expect([...b.gate.moves, ...b.gate.controls, ...b.gate.menus]).toEqual([]);
    }
    expect(out.stepId).toBe('welcome');
    boardIsThere(model);
    expect(soulsRedeemed(model.snapshot(), 0)).toBe(2);
    expect(soulsRedeemed(model.snapshot(), 1)).toBe(2);
    for (const seat of [0, 1] as const) {
      const deck = model.cards().filter((c) => c.zone === 'deck' && c.ownerSeat === seat).sort((a, b) => a.zoneIndex - b.zoneIndex);
      expect(deck.map((c) => c.def.name)).toEqual(expectedDeck(lesson, 0, seat));
    }
  });

  it('carries on where a reload cut it off', async () => {
    const model = createTableModel(lesson);
    const first = runLesson(lesson, startProgress(), model.snapshot());
    if (first.next.kind !== 'repair') throw new Error('expected the board');
    await runRepairs(first.next.repairs.slice(0, 3), model);
    await setUp(model);
    boardIsThere(model);
  });

  it('never comes back once the lesson has begun', async () => {
    const model = createTableModel(lesson);
    const { out } = await setUp(model);
    const goliath = findCard(model.snapshot(), { seat: 1, name: 'Goliath' })!;
    await model.moveCard(goliath.id, 'discard', '', '', 1);
    const later = runLesson(lesson, { ...out.progress, stepIndex: 1, baseline: null }, model.snapshot());
    expect(later.status).toBe('say');
  });

  it('names only dealt cards, in every lesson that has one', () => {
    for (const l of LESSONS) expect(startingBoardProblems(l.lesson), l.title).toEqual([]);
    const wrong = (name: string, zone: 'territory' | 'land-of-redemption'): Lesson => ({
      ...lesson, start: { phase: 'preparation', cards: [{ card: { seat: 0, name }, to: { zone, seat: 0 } }] },
    });
    expect(startingBoardProblems(wrong('Gideon', 'territory'))).toEqual(['Gideon is not dealt']);
    expect(startingBoardProblems(wrong('Elhanan', 'land-of-redemption'))).toEqual(['Elhanan cannot start in land-of-redemption']);
    expect(startingBoardProblems(wrong('Nobody', 'territory'))).toEqual(["Nobody is not in seat 0's deck"]);
  });
});
