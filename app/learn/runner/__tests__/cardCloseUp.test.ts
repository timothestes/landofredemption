// A line about one part of a card close up (Tola, early in lesson 1): what the
// table gets from it, with the card on screen, after a reload and looked back at.

import { describe, expect, it } from 'vitest';
import { ALL_LESSON_CARDS } from '../../lessons/cards';
import { EGYPTIAN_CHARIOTEERS, TOLA } from '../../lessons/firstBattle/cards';
import { firstBattleLesson as lesson } from '../../lessons/firstBattle/lesson';
import type { CardPart } from '../../lessons/types';
import { linesBefore, resolveLineTarget } from '../lessonLines';
import { parseSavedPosition, resumeProgress, toSavedPosition } from '../lessonResume';
import { movesInSight, nextBubble, runLesson, startProgress, type LessonProgress } from '../lessonRunner';
import { createTableModel } from '../tableModel';

const tola = { seat: 0, name: TOLA.name } as const;
const EVIL = ALL_LESSON_CARDS.filter((c) => c.type === 'Evil Character').map((c) => c.name);
const PARTS: CardPart[] = ['whole', 'icon', 'numbers', 'brigade', 'ability', 'verse'];
const stepIndex = lesson.steps.findIndex((s) => s.id === 'read-card');
const at = (bubbleIndex: number): LessonProgress => ({ ...startProgress(), stepIndex, bubbleIndex });
const model = createTableModel(lesson);

describe('the lines about a card close up', () => {
  it('light one part of the same card after another, and Next goes through them', () => {
    let progress = at(0);
    for (const part of PARTS) {
      const out = runLesson(lesson, progress, model.snapshot());
      expect(out).toMatchObject({ stepId: 'read-card', status: 'say', next: { kind: 'wait' }, tutor: { showNext: true, preview: tola } });
      expect(out.highlight).toEqual({ kind: 'cardPart', card: tola, part });
      progress = nextBubble(lesson, out.progress);
    }
    // Then the card is gone, and the three Evil Characters in hand are ringed.
    const after = runLesson(lesson, progress, model.snapshot());
    expect(after.stepId).toBe('read-card');
    const held = model.snapshot().cards.filter((c) => c.zone === 'hand' && c.ownerSeat === 0 && EVIL.includes(c.name));
    expect(held).toHaveLength(3);
    expect(after.highlight).toEqual({ kind: 'cards', cardIds: held.map((c) => c.id) });
    expect(after.tutor?.preview).toEqual({ seat: 0, name: EGYPTIAN_CHARIOTEERS.name });
  });

  it('let the learner move nothing, not even the card itself', () => {
    for (let i = 0; i < PARTS.length; i++) {
      const out = runLesson(lesson, at(i), model.snapshot());
      expect(out.gate, PARTS[i]).toEqual({ moves: [], controls: [], menus: [], notes: [] });
      expect(movesInSight(lesson, out, model.snapshot()), PARTS[i]).toEqual([]);
    }
  });

  it('come back to the same line after a reload', () => {
    const game = { code: 'ABC234', gameId: '77' };
    for (let i = 0; i < PARTS.length; i++) {
      const saved = parseSavedPosition(JSON.stringify(toSavedPosition(lesson, game, at(i), 1000)));
      const out = runLesson(lesson, resumeProgress(lesson, game, saved)!, model.snapshot());
      expect(out.highlight).toEqual({ kind: 'cardPart', card: tola, part: PARTS[i] });
    }
  });

  it('show the card again when looked back at, wherever the card is by then', () => {
    const said = linesBefore(lesson, { ...startProgress(), stepIndex: lesson.steps.length - 1 }).filter((l) => l.pointAt?.kind === 'cardPart');
    const gone = { ...model.snapshot(), cards: model.snapshot().cards.filter((c) => c.name !== TOLA.name) };
    expect(said.map((l) => resolveLineTarget(l.pointAt, gone))).toEqual(PARTS.map((part) => ({ kind: 'cardPart', card: tola, part })));
    expect(said.every((l) => l.preview?.name === TOLA.name)).toBe(true);
  });
});
