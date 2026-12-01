// An optional `do` step (lesson 5's characters into territory in the Discard
// Phase): the learner may make one of its moves, or choose Next to move on.
// Played on the in-memory table model, like the runner's other tests.

import { describe, expect, it } from 'vitest';
import type { Lesson, LessonCard, LessonCardType } from '../../lessons/types';
import { findCard, nextBubble, runLesson, startProgress, type RunnerOutput } from '../lessonRunner';
import { createTableModel, type TableModel } from '../tableModel';
import { playLesson } from './playLesson';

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
const JEPHTHAH = card('Jephthah', 'Hero', '7', '4');
const HANNAH = card('Hannah', 'Hero', '2', '2');
const FILLER = card('Filler', 'Evil Character', '1', '1');

const mine = (name: string) => ({ seat: 0, name }) as const;
const myHand = { zone: 'hand', seat: 0 } as const;
const myTerritory = { zone: 'territory', seat: 0 } as const;

const lesson = (optional: boolean): Lesson => ({
  id: 'optional',
  learnerSeat: 0,
  firstSeat: 0,
  seats: [
    { displayName: 'You', deck: [ELI, JEPHTHAH, HANNAH, FILLER], handSize: 3 },
    { displayName: 'Opponent', deck: [FILLER, FILLER, FILLER], handSize: 2 },
  ],
  stopped: { text: 'Stopped.', mood: 'sad' },
  steps: [
    {
      id: 'down',
      kind: 'do',
      ...(optional ? { optional: true as const } : {}),
      bubble: { text: 'Put Jephthah or Eli in your territory, or choose Next.', mood: 'question' },
      allow: {
        moves: [
          { card: mine(ELI.name), from: myHand, to: myTerritory },
          { card: mine(JEPHTHAH.name), from: myHand, to: myTerritory },
        ],
      },
      expect: [
        {
          type: 'anyOf',
          of: [
            { type: 'cardInZone', card: mine(ELI.name), zone: 'territory', seat: 0 },
            { type: 'cardInZone', card: mine(JEPHTHAH.name), zone: 'territory', seat: 0 },
          ],
        },
      ],
      notThatOne: ['Not quite. Jephthah or Eli, or choose Next.'],
    },
    { id: 'after', kind: 'say', bubbles: [{ text: 'After.', mood: 'happy' }] },
    { id: 'done', kind: 'complete', bubble: { text: 'Done.', mood: 'happy' }, learned: [] },
  ],
});

const first = (l: Lesson, model: TableModel): RunnerOutput => runLesson(l, startProgress(), model.snapshot());

describe('an optional do step', () => {
  it('shows Next on its line, and lets through only its own moves', () => {
    const l = lesson(true);
    const out = first(l, createTableModel(l));
    expect(out.stepId).toBe('down');
    expect(out.status).toBe('do');
    expect(out.tutor?.showNext).toBe(true);
    expect(out.gate.moves).toHaveLength(2);
  });

  it('moves on when Next is chosen, with no move made', () => {
    const l = lesson(true);
    const model = createTableModel(l);
    const out = first(l, model);
    const after = runLesson(l, nextBubble(l, out.progress), model.snapshot());
    expect(after.stepId).toBe('after');
    expect(model.snapshot().cards.filter((c) => c.zone === 'territory')).toHaveLength(0);
  });

  it('moves on when one of its moves is made', async () => {
    const l = lesson(true);
    const { trace } = await playLesson(l, createTableModel(l), { takeOptional: true });
    expect(trace.at(-1)?.status).toBe('complete');
    const model = createTableModel(l);
    await playLesson(l, model, { takeOptional: true });
    expect(findCard(model.snapshot(), mine(ELI.name))?.zone).toBe('territory');
  });

  it('is skipped by the test learner unless asked to take it', async () => {
    const l = lesson(true);
    const model = createTableModel(l);
    const { out } = await playLesson(l, model);
    expect(out.status).toBe('complete');
    expect(model.snapshot().cards.filter((c) => c.zone === 'territory')).toHaveLength(0);
  });
});

describe('a do step that is not optional', () => {
  it('has no Next, and Next changes nothing', () => {
    const l = lesson(false);
    const out = first(l, createTableModel(l));
    expect(out.tutor?.showNext).toBe(false);
    expect(nextBubble(l, out.progress)).toEqual(out.progress);
  });
});
