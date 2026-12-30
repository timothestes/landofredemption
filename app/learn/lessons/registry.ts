// The "Learn to play" course: every lesson in the order it is taught, the
// ones not written yet included. This is the one place a lesson is
// registered: /learn shows the whole outline and lets the written lessons be
// played, the play page hosts them (app/play/lesson/lessonHost.ts), and a
// lesson's end screen offers the next written one. The plan behind the
// outline is docs/superpowers/specs/2026-11-28-learn-roadmap.md.
//
// To add a lesson: write its script in its own folder beside firstBattle/,
// and give its place in COURSE the script and a length. Its cards come from
// `./cards` (see `./cardNames` for how a new card is brought in).

import { toLessonList, toPlannedList, type LessonInfo, type LessonLevel, type PlannedLessonInfo } from '../lessonList';
import { bandAndNegateLesson } from './bandAndNegate/lesson';
import { dominantsLesson } from './dominants/lesson';
import { firstBattleLesson } from './firstBattle/lesson';
import { firstStrikeLesson } from './firstStrike/lesson';
import { fortressesLesson } from './fortresses/lesson';
import { interruptAndPreventLesson } from './interruptAndPrevent/lesson';
import { lostSoulsLesson } from './lostSouls/lesson';
import { massBandingLesson } from './massBanding/lesson';
import { pickingYourFightLesson } from './pickingYourFight/lesson';
import { protectLesson } from './protect/lesson';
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
  level: LessonLevel;
}

/** A place in the course for a lesson that has not been written yet. */
export interface PlannedEntry {
  lesson?: undefined;
  title: string;
  teaches: string;
  level: LessonLevel;
}

export const COURSE: ReadonlyArray<LessonEntry | PlannedEntry> = [
  {
    lesson: firstBattleLesson,
    title: 'Your first game',
    teaches: 'Heroes, battles and rescuing Lost Souls',
    minutes: 10,
    level: 'beginner',
  },
  {
    lesson: bandAndNegateLesson,
    title: 'Banding and negate',
    teaches: 'Two characters in one battle, undoing an ability, and keeping a weapon',
    minutes: 12,
    level: 'beginner',
  },
  {
    lesson: interruptAndPreventLesson,
    title: 'Interrupt and prevent',
    teaches: 'Stopping a card before it works, pausing it part-way, and the card menu',
    minutes: 14,
    level: 'beginner',
  },
  {
    lesson: dominantsLesson,
    title: 'Dominants',
    teaches: 'Cards either player can play at any time, and when to hold Son of God',
    minutes: 12,
    level: 'beginner',
  },
  {
    lesson: lostSoulsLesson,
    title: 'Lost Souls',
    teaches: 'Bringing Lost Souls out, guarding them, and when to use a negate',
    minutes: 15,
    level: 'beginner',
  },
  {
    lesson: protectLesson,
    title: 'Protect',
    teaches: 'What a protected card is safe from, what it is not, and the ways around it',
    minutes: 15,
    level: 'intermediate',
  },
  {
    lesson: fortressesLesson,
    title: 'Fortresses, Artifacts and the Reserve',
    teaches: 'Cards that stay in play, and the cards set aside before the game',
    minutes: 18,
    level: 'intermediate',
  },
  {
    lesson: pickingYourFightLesson,
    title: 'Picking your fight',
    teaches: "Choosing who blocks, sending Heroes out of battle, and borrowing your opponent's Hero",
    minutes: 15,
    level: 'intermediate',
  },
  {
    lesson: firstStrikeLesson,
    title: 'First strike and paralyze',
    teaches: 'A short drill: keeping a blocker out of battle, and surviving when both sides would fall',
    minutes: 5,
    level: 'advanced',
  },
  {
    lesson: massBandingLesson,
    title: 'Mass banding',
    teaches: 'A short drill: three or more characters in one battle, and two ways to break up a band',
    minutes: 5,
    level: 'advanced',
  },
  { title: 'Star abilities', teaches: 'Abilities marked STAR, and when you can use them', level: 'advanced' },
  { title: 'Toss', teaches: 'What tossing an enhancement does to a battle', level: 'advanced' },
  { title: 'Sites', teaches: 'Lost Souls kept in a Site, and getting in to rescue them', level: 'advanced' },
  { title: 'Building a deck', teaches: 'Putting together your own deck to play other people', level: 'advanced' },
];

/** The lessons that have been written, in course order. */
export const LESSONS: LessonEntry[] = COURSE.filter((e): e is LessonEntry => e.lesson !== undefined);

/** The written lessons as plain rows for a page to show, numbered by their place in the course. */
export const LESSON_LIST: LessonInfo[] = toLessonList(COURSE);

/** The lessons still to be written, as rows for the outline on /learn. */
export const PLANNED_LIST: PlannedLessonInfo[] = toPlannedList(COURSE);
