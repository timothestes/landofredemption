// The list of lessons as /learn and a lesson's end screen show it: which
// lesson comes next, which are done, and what each row offers. Plain data in
// and out. The lessons themselves (scripts and cards) are registered in
// app/learn/lessons/registry.ts and are not imported here, so /learn can show
// the list without loading a single script.

/** What a list row says about a lesson. */
export interface LessonInfo {
  id: string;
  /** Its place in the list, from 1. */
  number: number;
  title: string;
  /** What it teaches, in a few words. */
  teaches: string;
  /** Roughly how long it takes. */
  minutes: number;
}

/** The list rows for registered lessons, numbered in the order given. */
export function toLessonList(
  entries: ReadonlyArray<{ lesson: { id: string }; title: string; teaches: string; minutes: number }>,
): LessonInfo[] {
  return entries.map((e, i) => ({ id: e.lesson.id, number: i + 1, title: e.title, teaches: e.teaches, minutes: e.minutes }));
}

/** The lesson that follows `lessonId` in the list, or null after the last one (or for an id not on the list). */
export function lessonAfter(list: readonly LessonInfo[], lessonId: string): LessonInfo | null {
  const at = list.findIndex((l) => l.id === lessonId);
  return at < 0 ? null : list[at + 1] ?? null;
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
