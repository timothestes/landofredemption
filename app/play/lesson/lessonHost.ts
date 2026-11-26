// Hosting a "Learn to play" lesson on the play page: which lessons there are,
// and what the table needs to start one.
//
// A lesson is asked for through the play page's session parameters
// (`role: 'lesson'` plus a `lessonId`), which app/learn/startLesson.ts writes.
//
// Spec: docs/superpowers/specs/2026-11-25-learn-to-play-lesson-design.md §3.

import { firstBattleGameSetup, firstBattleLesson } from '@/app/learn/lessons/firstBattle/lesson';
import type { Lesson } from '@/app/learn/lessons/types';

/** Where a lesson sends the learner instead of the /play lobby. */
export const LESSON_HOME_PATH = '/learn';

/**
 * Everything `create_lesson_game` needs apart from the game code. The decks
 * are JSON arrays of cards in the shape `create_solo_game` takes
 * (GameCardData), dealt in array order with no shuffle: the first card is the
 * top of the deck. The learner is seat 0, the opponent seat 1.
 */
export interface LessonSetup {
  lessonId: string;
  displayNameLearner: string;
  displayNameOpponent: string;
  deckDataLearner: string;
  deckDataOpponent: string;
  /** Opening hand sizes. A Lost Soul drawn into the opening hand goes to the
   *  Land of Bondage and is replaced, as on any table. */
  handSizeLearner: number;
  handSizeOpponent: number;
  firstSeat: 0 | 1;
}

const LESSONS: Record<string, { lesson: Lesson; setup: () => LessonSetup }> = {
  [firstBattleLesson.id]: { lesson: firstBattleLesson, setup: firstBattleGameSetup },
};

// The id comes from session storage, so only the table's own keys count.
const entry = (lessonId: string) =>
  Object.prototype.hasOwnProperty.call(LESSONS, lessonId) ? LESSONS[lessonId] : null;

/** The lesson (its steps and Baboony Tim's lines), or null when there is no such lesson. */
export function getLesson(lessonId: string): Lesson | null {
  return entry(lessonId)?.lesson ?? null;
}

/** The setup for a lesson id, or null when there is no such lesson. */
export function getLessonSetup(lessonId: string): LessonSetup | null {
  return entry(lessonId)?.setup() ?? null;
}
