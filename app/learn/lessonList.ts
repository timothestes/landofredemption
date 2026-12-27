// The list of lessons as /learn and a lesson's end screen show it: which
// lesson comes next, which are done, and what each row offers. Plain data in
// and out. The lessons themselves (scripts and cards) are registered in
// app/learn/lessons/registry.ts and are not imported here, so /learn can show
// the list without loading a single script.

/**
 * Where a lesson sits in the course. Beginner lessons are whole games with
 * every move given; intermediate ones are whole games where the learner
 * chooses; advanced ones are short drills.
 */
export type LessonLevel = 'beginner' | 'intermediate' | 'advanced';

/** What a list row says about a lesson. */
export interface LessonInfo {
  id: string;
  /** Its place in the course, from 1, counting lessons not written yet. */
  number: number;
  title: string;
  /** What it teaches, in a few words. */
  teaches: string;
  /** Roughly how long it takes. */
  minutes: number;
  level: LessonLevel;
}

/** A lesson on the course outline that has not been written yet: listed, not playable. */
export interface PlannedLessonInfo {
  number: number;
  title: string;
  teaches: string;
  level: LessonLevel;
}

/** One place in the course outline. A lesson that has been written carries its script. */
interface CourseListEntry {
  lesson?: { id: string };
  title: string;
  teaches: string;
  minutes?: number;
  level: LessonLevel;
}

/** The playable lessons in the course, each numbered by its place in the whole outline. */
export function toLessonList(entries: ReadonlyArray<CourseListEntry>): LessonInfo[] {
  return entries.flatMap((e, i) =>
    e.lesson
      ? [{ id: e.lesson.id, number: i + 1, title: e.title, teaches: e.teaches, minutes: e.minutes ?? 0, level: e.level }]
      : [],
  );
}

/** The lessons in the course that are not written yet, numbered the same way. */
export function toPlannedList(entries: ReadonlyArray<CourseListEntry>): PlannedLessonInfo[] {
  return entries.flatMap((e, i) =>
    e.lesson ? [] : [{ number: i + 1, title: e.title, teaches: e.teaches, level: e.level }],
  );
}

/** The playable lesson that follows `lessonId` in the list, or null after the last one (or for an id not on the list). */
export function lessonAfter(list: readonly LessonInfo[], lessonId: string): LessonInfo | null {
  const at = list.findIndex((l) => l.id === lessonId);
  return at < 0 ? null : list[at + 1] ?? null;
}

/** The course's next place after `lessonId` when that lesson is not written yet, or null. */
export function plannedAfter(
  list: readonly LessonInfo[],
  planned: readonly PlannedLessonInfo[],
  lessonId: string,
): PlannedLessonInfo | null {
  const lesson = list.find((l) => l.id === lessonId);
  return lesson ? planned.find((p) => p.number === lesson.number + 1) ?? null : null;
}

/**
 * True for a lesson whose end is the moment to try a real game: the last
 * beginner lesson, which has covered a whole turn, and the last lesson
 * written, which has nothing after it.
 */
export function readyForFullGame(list: readonly LessonInfo[], lessonId: string): boolean {
  const at = list.findIndex((l) => l.id === lessonId);
  if (at < 0) return false;
  const next = list[at + 1];
  return !next || (list[at].level === 'beginner' && next.level !== 'beginner');
}

/**
 * `next` is the first lesson not yet finished: the one the page's primary
 * button starts. `later` is any other unfinished lesson. Nothing is locked: a
 * later lesson can be started, it only says which lesson is best taken first.
 */
export type LessonStatus = 'done' | 'next' | 'later';

export interface LessonRow extends LessonInfo {
  status: LessonStatus;
  /** For a `later` lesson: the number of the nearest unfinished lesson before it. */
  bestAfter: number | null;
  /** The table code of this lesson's game left part-way, when it can still be gone back to. */
  continueCode: string | null;
}

/**
 * One row per lesson, in list order. `isDone` and `continueCodeOf` are what
 * this browser remembers (lessonProgress.ts and runner/lessonResume.ts).
 */
export function lessonRows(
  list: readonly LessonInfo[],
  isDone: (lessonId: string) => boolean,
  continueCodeOf: (lessonId: string) => string | null,
): LessonRow[] {
  let unfinishedBefore: number | null = null;
  return list.map((info) => {
    const done = isDone(info.id);
    const row: LessonRow = {
      ...info,
      status: done ? 'done' : unfinishedBefore === null ? 'next' : 'later',
      bestAfter: done ? null : unfinishedBefore,
      continueCode: continueCodeOf(info.id),
    };
    if (!done) unfinishedBefore = info.number;
    return row;
  });
}
