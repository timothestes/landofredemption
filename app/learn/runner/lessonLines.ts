// The lines Baboony Tim has already said in a lesson, for looking back over
// them. Pure: they are read off the script from the learner's place in it, not
// from a record of what was shown, so they are the same after a reload.
//
// Looking back shows a line again. It never changes the table or the
// learner's place.

import type { CardRef, Lesson, LessonTarget, Mood, TableSnapshot } from '../lessons/types';
import { findCard, type LessonProgress, type ResolvedTarget } from './lessonRunner';
import { stepApplies } from './stepOrder';

export interface PastLine {
  /** The step the line belongs to: its place in `lesson.steps`, and its id. */
  stepIndex: number;
  stepId: string;
  text: string;
  mood: Mood;
  /** What the line pointed at when it was said, or null. */
  pointAt: LessonTarget | null;
  /** The card it showed in the card preview: its `preview`, or else the card it pointed at. */
  preview: CardRef | null;
}

/**
 * Every line before the one showing now, oldest first: each bubble of a `say`
 * step, a `do` step's instruction, and an `opponent` step's line when it has
 * one. The lines said when a move was refused ("Not that one") are not kept,
 * and nor are the steps of a route not taken.
 */
export function linesBefore(lesson: Lesson, progress: LessonProgress): PastLine[] {
  const lines: PastLine[] = [];
  const last = Math.min(progress.stepIndex, lesson.steps.length - 1);
  for (let stepIndex = 0; stepIndex <= last; stepIndex++) {
    const step = lesson.steps[stepIndex];
    if (!stepApplies(step, progress.routes)) continue;
    const current = stepIndex === progress.stepIndex;
    const bubbles =
      step.kind === 'say' ? (current ? step.bubbles.slice(0, Math.min(progress.bubbleIndex, step.bubbles.length - 1)) : step.bubbles)
        // The current step's own line is the one showing (or is still to come). A branch and a rewind have none.
        : current || step.kind === 'complete' || step.kind === 'branch' || step.kind === 'rewind' || !step.bubble ? []
        : [step.bubble];
    for (const bubble of bubbles) {
      lines.push({
        stepIndex,
        stepId: step.id,
        text: bubble.text,
        mood: bubble.mood,
        pointAt: bubble.pointAt ?? null,
        preview: bubble.preview ?? (bubble.pointAt?.kind === 'card' ? bubble.pointAt.card : null),
      });
    }
  }
  return lines;
}

/**
 * What a line's target is on the table as it stands now, or null when the
 * line points at nothing or its cards cannot be found. Only good for a line
 * of the step the lesson is on: the table has moved on since older ones.
 */
export function resolveLineTarget(target: LessonTarget | null, table: TableSnapshot): ResolvedTarget | null {
  if (!target) return null;
  if (target.kind === 'card' || target.kind === 'windowCard') {
    const card = findCard(table, target.card);
    return card ? { kind: target.kind, cardId: card.id, card: target.card } : null;
  }
  if (target.kind === 'cards') {
    const cardIds = target.cards.flatMap((ref) => findCard(table, ref)?.id ?? []);
    return cardIds.length > 0 ? { kind: 'cards', cardIds } : null;
  }
  return target;
}
