// The lines Baboony Tim has already said in a lesson, for looking back over
// them. Pure: they are read off the script from the learner's place in it, not
// from a record of what was shown, so they are the same after a reload.
//
// Looking back shows a line again. It never changes the table or the
// learner's place. Also here: whether Tim hops for joy at the line showing.

import type { Bubble, CardRef, Lesson, LessonTarget, Mood, Step, TableSnapshot } from '../lessons/types';
import { findCard, type LessonProgress, type ResolvedTarget } from './lessonRunner';
import { stepApplies, stepBefore } from './stepOrder';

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

/** A step's own line at this place: a `say` step's bubble, or a `do` or `opponent` step's line. Not a refusal. */
function ownLine(step: Step | undefined, bubbleIndex: number): Bubble | undefined {
  if (step?.kind === 'say') return step.bubbles[Math.min(bubbleIndex, step.bubbles.length - 1)];
  return step?.kind === 'do' || step?.kind === 'opponent' ? step.bubble : undefined;
}

/**
 * Every line before the one showing now, oldest first: each bubble of a `say`
 * step, a `do` step's instruction, and an `opponent` step's line when it has
 * one. The lines said when a move was refused ("Not that one") are not kept,
 * and nor are the steps of a route not taken.
 *
 * A line said again word for word by the step after it (a turn's goal, kept
 * up through its phase steps) is kept once, the last time it was said, and
 * not at all while it is still the line showing: Back never shows the same
 * words twice running.
 */
export function linesBefore(lesson: Lesson, progress: LessonProgress): PastLine[] {
  const lines = everyLineBefore(lesson, progress);
  const once = lines.filter((line, i) => lines[i + 1]?.text !== line.text);
  const showing = progress.missCount === 0 ? ownLine(lesson.steps[progress.stepIndex], progress.bubbleIndex)?.text : undefined;
  if (once.length > 0 && once[once.length - 1].text === showing) once.pop();
  return once;
}

/**
 * Whether Tim hops for joy at the line showing now: it is the first line
 * after the learner has done what a `do` step asked. Not at a sad line (a trap
 * sprung, a block that lost), not at a surprised one (the opponent acting on
 * the learner: a block, a card played against them), and not at the same
 * words as that step's own line (a turn's goal, kept up through its phase
 * steps): there is nothing new to hop at.
 */
export function cheersAt(lesson: Lesson, progress: LessonProgress): boolean {
  if (progress.bubbleIndex !== 0) return false;
  const before = stepBefore(lesson, progress);
  const line = ownLine(lesson.steps[progress.stepIndex], 0);
  return before?.kind === 'do' && !!line && line.mood !== 'sad' && line.mood !== 'surprised' && line.text !== before.bubble.text;
}

function everyLineBefore(lesson: Lesson, progress: LessonProgress): PastLine[] {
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
        preview: bubble.preview ?? (bubble.pointAt?.kind === 'card' || bubble.pointAt?.kind === 'cardPart' ? bubble.pointAt.card : null),
      });
    }
  }
  return lines;
}

/**
 * What a line's target is on the table as it stands now, or null when the
 * line points at nothing or its cards cannot be found. Only good for a line
 * of the step the lesson is on: the table has moved on since older ones. (A
 * card close up is not on the table, and is good for any line.)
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
