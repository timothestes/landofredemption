// A line that rings a card where a window over the table shows it (Prisoner
// in the soul chooser): it resolves to the card's id, previews the card, and
// re-reads the same way.

import { describe, expect, it } from 'vitest';
import type { Lesson, LessonCard, LessonCardType } from '../../lessons/types';
import { resolveLineTarget } from '../lessonLines';
import { runLesson, startProgress } from '../lessonRunner';
import { createTableModel } from '../tableModel';

const card = (name: string, type: LessonCardType): LessonCard => ({
  key: name.toLowerCase().replace(/[^a-z]+/g, '-'),
  name,
  type,
  brigade: '',
  strength: type === 'Hero' ? '1' : '',
  toughness: type === 'Hero' ? '1' : '',
  alignment: type === 'Hero' ? 'Good' : 'Neutral',
  reference: '',
  ability: '',
  identifier: '',
  cardSet: 'Lesson',
  cardImgFile: '',
});

const PRISONER = card('Lost Soul "Prisoner"', 'Lost Soul');
const FILLER = card('Filler', 'Hero');
const prisoner = { seat: 0, name: PRISONER.name } as const;

const lesson: Lesson = {
  id: 'window-card',
  learnerSeat: 0,
  firstSeat: 0,
  seats: [
    { displayName: 'You', deck: [PRISONER, FILLER, FILLER, FILLER], handSize: 2 },
    { displayName: 'Opponent', deck: [FILLER, FILLER, FILLER], handSize: 2 },
  ],
  stopped: { text: 'Stopped.', mood: 'sad' },
  steps: [
    { id: 'pick', kind: 'say', bubbles: [{ text: 'Pick Prisoner to give up.', mood: 'question', pointAt: { kind: 'windowCard', card: prisoner } }] },
    { id: 'done', kind: 'complete', bubble: { text: 'Done.', mood: 'happy' }, learned: [] },
  ],
};

describe('a card ringed in a window over the table', () => {
  it('resolves to the card, and previews it', () => {
    const model = createTableModel(lesson);
    const out = runLesson(lesson, startProgress(), model.snapshot());
    const id = model.snapshot().cards.find((c) => c.name === PRISONER.name)!.id;
    expect(out.highlight).toEqual({ kind: 'windowCard', cardId: id, card: prisoner });
    expect(out.tutor?.preview).toEqual(prisoner);
  });

  it('resolves the same way when the line is read again', () => {
    const model = createTableModel(lesson);
    const id = model.snapshot().cards.find((c) => c.name === PRISONER.name)!.id;
    expect(resolveLineTarget({ kind: 'windowCard', card: prisoner }, model.snapshot()))
      .toEqual({ kind: 'windowCard', cardId: id, card: prisoner });
  });

  it('rings nothing when the card is not on the table', () => {
    const model = createTableModel(lesson);
    expect(resolveLineTarget({ kind: 'windowCard', card: { seat: 1, name: 'Nobody' } }, model.snapshot())).toBeNull();
  });
});
