// Hosting a "Learn to play" lesson on the play page: finding a lesson by its
// id, and what the table needs to start it. Which lessons there are is in
// app/learn/lessons/registry.ts.
//
// A lesson is asked for through the play page's session parameters
// (`role: 'lesson'` plus a `lessonId`), which app/learn/startLesson.ts writes.
//
// Spec: docs/superpowers/specs/2026-11-25-learn-to-play-lesson-design.md §3.

import { toDeckData } from '@/app/learn/lessons/cards';
import { LESSONS } from '@/app/learn/lessons/registry';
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

/** The lesson (its steps and Baboony Tim's lines), or null when there is no such lesson. */
export function getLesson(lessonId: string): Lesson | null {
  // The id comes from session storage, so only a registered lesson's own id counts.
  return LESSONS.find((e) => e.lesson.id === lessonId)?.lesson ?? null;
}

/** The setup for a lesson id, or null when there is no such lesson. */
export function getLessonSetup(lessonId: string): LessonSetup | null {
  const lesson = getLesson(lessonId);
  if (!lesson) return null;
  // The game server seats the learner at 0 and the scripted opponent at 1.
  const [learner, opponent] = lesson.seats;
  return {
    lessonId: lesson.id,
    displayNameLearner: learner.displayName,
    displayNameOpponent: opponent.displayName,
    deckDataLearner: toDeckData(learner.deck, learner.reserve),
    deckDataOpponent: toDeckData(opponent.deck, opponent.reserve),
    handSizeLearner: learner.handSize,
    handSizeOpponent: opponent.handSize,
    firstSeat: lesson.firstSeat,
  };
}
