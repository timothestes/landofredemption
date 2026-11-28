// Every "Learn to play" lesson, in the order they are taught. This is the one
// place a lesson is registered: /learn lists what is here, the play page hosts
// it (app/play/lesson/lessonHost.ts), and a lesson's end screen offers the one
// after it.
//
// To add a lesson: write its script in its own folder beside firstBattle/, and
// add its entry to LESSONS. Its cards come from `./cards` (see `./cardNames`
// for how a new card is brought in).

import { toLessonList, type LessonInfo } from '../lessonList';
import { bandAndNegateLesson } from './bandAndNegate/lesson';
import { firstBattleLesson } from './firstBattle/lesson';
import type { Lesson } from './types';

export interface LessonEntry {
  /** The script. Its `id` is the lesson's id everywhere. */
  lesson: Lesson;
  /** The lesson's name on /learn and on the end screen of the lesson before it. */
  title: string;
  /** What it teaches, in a few plain words, with no full stop. */
  teaches: string;
  /** Roughly how long it takes to play. */
  minutes: number;
}

export const LESSONS: LessonEntry[] = [
  {
    lesson: firstBattleLesson,
    title: 'Your first game',
    teaches: 'Heroes, battles and rescuing Lost Souls',
    minutes: 10,
  },
  {
    lesson: bandAndNegateLesson,
    title: 'Banding and negate',
    teaches: 'Two characters in one battle, undoing an ability, and keeping a weapon',
    minutes: 12,
  },
];

/** The same lessons as plain rows for a page to show, numbered from 1. */
export const LESSON_LIST: LessonInfo[] = toLessonList(LESSONS);
