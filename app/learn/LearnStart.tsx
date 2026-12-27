'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check, Swords } from 'lucide-react';
import {
  lessonRows,
  type LessonInfo,
  type LessonLevel,
  type LessonRow,
  type PlannedLessonInfo,
} from './lessonList';
import { isLessonDone } from './lessonProgress';
import { canOfferContinue, readSavedPosition } from './runner/lessonResume';
import { continueLesson, startLesson } from './startLesson';

const PRIMARY =
  'inline-flex min-h-11 w-full items-center justify-center rounded-md bg-primary px-6 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-70 sm:w-auto';
const OUTLINE =
  'inline-flex min-h-11 w-full items-center justify-center rounded-md border border-border px-6 text-sm font-semibold transition-colors hover:bg-muted/40 sm:w-auto';
const QUIET =
  'inline-flex min-h-11 items-center text-sm text-muted-foreground underline underline-offset-2 transition-colors hover:text-foreground disabled:opacity-70 [@media(pointer:fine)]:sm:min-h-0';
const LABEL = 'text-[11px] font-medium uppercase tracking-[0.1em] text-muted-foreground';
const NUMBER = 'text-xl font-semibold leading-6 tabular-nums';

/** The three parts of the course, in order, and what each asks of the learner. */
export const LEVELS: ReadonlyArray<{ level: LessonLevel; label: string; about: string }> = [
  { level: 'beginner', label: 'Beginner', about: 'Whole games. BaboonyTim shows you every move.' },
  { level: 'intermediate', label: 'Intermediate', about: 'Whole games where you choose the moves.' },
  { level: 'advanced', label: 'Advanced', about: 'Short drills, one rule at a time.' },
];

const twoDigits = (n: number) => String(n).padStart(2, '0');

/**
 * The course outline on /learn: every lesson in order, grouped by level. A
 * written lesson says what it teaches, how long it takes and whether it is
 * done; the first unfinished one carries the page's one primary button. No
 * written lesson is locked: a later one says which lesson is best taken first
 * and can still be started. A lesson left part-way a short while ago offers
 * the way back into it. A lesson not written yet is listed, greyed, as coming
 * soon.
 */
export default function LearnStart({ lessons, planned }: { lessons: LessonInfo[]; planned: PlannedLessonInfo[] }) {
  const router = useRouter();
  // Until this browser has been read, every visitor is a new one.
  const [rows, setRows] = useState<LessonRow[]>(() => lessonRows(lessons, () => false, () => null));
  /** The button that was pressed, while the table opens. */
  const [opening, setOpening] = useState<string | null>(null);

  // Read after mount: the server cannot know what this browser has done.
  useEffect(() => {
    const now = Date.now();
    setRows(
      lessonRows(lessons, isLessonDone, (id) => {
        const saved = readSavedPosition(id);
        return canOfferContinue(saved, id, now) ? saved.code : null;
      }),
    );
  }, [lessons]);

  const go = (path: string) => router.push(path);
  const start = (row: LessonRow) => {
    setOpening(`start:${row.id}`);
    startLesson(go, row.id);
  };
  const resume = (row: LessonRow, code: string) => {
    setOpening(`continue:${row.id}`);
    continueLesson(go, code, row.id);
  };
  const busy = opening !== null;
  const allDone = rows.length > 0 && rows.every((row) => row.status === 'done');
  const lastWritten = rows.length > 0 ? rows[rows.length - 1].number : null;

  const outline: Array<{ kind: 'lesson'; row: LessonRow } | { kind: 'planned'; info: PlannedLessonInfo }> = [
    ...rows.map((row) => ({ kind: 'lesson' as const, row })),
    ...planned.map((info) => ({ kind: 'planned' as const, info })),
  ].sort((a, b) => (a.kind === 'lesson' ? a.row.number : a.info.number) - (b.kind === 'lesson' ? b.row.number : b.info.number));

  const renderLesson = (row: LessonRow) => {
    const { continueCode: code } = row;
    const starting = opening === `start:${row.id}`;
    const resuming = opening === `continue:${row.id}`;
    return (
      <li key={row.id} data-lesson-row={row.id} data-lesson-status={row.status} className="grid grid-cols-[2.5rem_1fr] gap-x-3 py-4">
        <span aria-hidden className={`${NUMBER} ${row.status === 'done' ? 'text-primary' : 'text-foreground'}`}>
          {twoDigits(row.number)}
        </span>
        <div className="min-w-0">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="font-semibold leading-6">
              <span className="sr-only">Lesson {row.number}: </span>
              {row.title}
            </h3>
            {row.status === 'done' && (
              <span className="flex shrink-0 items-center gap-1 text-sm font-medium text-primary">
                <Check className="h-4 w-4" aria-hidden />
                Done
              </span>
            )}
            {row.status === 'next' && <span className={`shrink-0 ${LABEL}`}>Next</span>}
          </div>
          <p className="mt-0.5 text-sm text-muted-foreground">{row.teaches}</p>
          <p className="text-sm tabular-nums text-muted-foreground">
            About {row.minutes} minutes
            {row.status === 'later' && row.bestAfter !== null && <>. Best after lesson {row.bestAfter}</>}
          </p>

          {row.status === 'next' ? (
            <div className="mt-3 flex flex-col gap-x-5 gap-y-1 sm:flex-row sm:items-center">
              <button type="button" disabled={busy} onClick={() => (code ? resume(row, code) : start(row))} className={PRIMARY}>
                {code
                  ? resuming ? 'Opening…' : `Continue lesson ${row.number}`
                  : starting ? 'Starting…' : `Start lesson ${row.number}`}
              </button>
              {code && (
                <button type="button" disabled={busy} onClick={() => start(row)} className={`${QUIET} justify-center`}>
                  {starting ? 'Starting…' : 'Start from the beginning'}
                </button>
              )}
            </div>
          ) : (
            <button type="button" disabled={busy} onClick={() => (code ? resume(row, code) : start(row))} className={`${QUIET} sm:mt-1`}>
              {code
                ? resuming ? 'Opening…' : `Continue lesson ${row.number}`
                : starting ? 'Starting…' : row.status === 'done' ? `Play lesson ${row.number} again` : `Start lesson ${row.number}`}
            </button>
          )}

          {allDone && row.number === lastWritten && (
            <p data-learn-all-done className="mt-3 text-sm text-muted-foreground">
              That is every lesson so far. Next:{' '}
              <Link href="/play/ai?level=easy" prefetch={false} className="underline underline-offset-2 hover:text-foreground">
                play the computer with a starter deck
              </Link>
              , or{' '}
              <Link href="/sign-up" className="underline underline-offset-2 hover:text-foreground">
                create an account
              </Link>{' '}
              to play other people.
            </p>
          )}
        </div>
      </li>
    );
  };

  // The first whole game without BaboonyTim, once the beginner lessons are done.
  const beginner = rows.filter((row) => row.level === 'beginner');
  const beginnerDone = beginner.length > 0 && beginner.every((row) => row.status === 'done');
  // Both starter decks hold cards that are only taught later than this row sits.
  const cardsLesson = rows.find((row) => row.id === 'fortresses');
  const renderComputerGame = () => (
    <li key="play-computer" data-learn-play-computer className="grid grid-cols-[2.5rem_1fr] gap-x-3 py-4">
      <Swords aria-hidden className="mt-0.5 h-5 w-5 text-muted-foreground" />
      <div className="min-w-0">
        <h3 className="font-semibold leading-6">Play the computer</h3>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Your first full game on your own, with a starter deck. Rescue five Lost Souls to win, one more than in the lessons.
        </p>
        {cardsLesson && cardsLesson.status !== 'done' && (
          <p className="mt-0.5 text-sm text-muted-foreground">
            The decks also use Artifacts and Fortresses, which lesson {cardsLesson.number} covers.
          </p>
        )}
        {!beginnerDone && beginner.length > 0 && (
          <p className="text-sm tabular-nums text-muted-foreground">
            Best after lesson {beginner[beginner.length - 1].number}
          </p>
        )}
        <Link
          href="/play/ai?level=easy"
          prefetch={false}
          className={allDone ? `${PRIMARY} mt-3` : beginnerDone ? `${OUTLINE} mt-3` : `${QUIET} sm:mt-1`}
        >
          Pick a starter deck
        </Link>
      </div>
    </li>
  );

  const renderPlanned = (info: PlannedLessonInfo) => (
    <li key={`planned-${info.number}`} data-lesson-planned={info.number} className="grid grid-cols-[2.5rem_1fr] gap-x-3 py-4">
      <span aria-hidden className={`${NUMBER} text-muted-foreground/50`}>
        {twoDigits(info.number)}
      </span>
      <div className="min-w-0">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="font-semibold leading-6 text-muted-foreground">
            <span className="sr-only">Lesson {info.number}: </span>
            {info.title}
          </h3>
          <span className={`shrink-0 ${LABEL} opacity-70`}>Coming soon</span>
        </div>
        <p className="mt-0.5 text-sm text-muted-foreground/80">{info.teaches}</p>
      </div>
    </li>
  );

  return (
    <div className="flex flex-col gap-10">
      {LEVELS.map(({ level, label, about }) => {
        const items = outline.filter((item) => (item.kind === 'lesson' ? item.row.level : item.info.level) === level);
        if (items.length === 0) return null;
        return (
          <section key={level} data-learn-level={level} aria-labelledby={`learn-level-${level}`}>
            <div className="flex flex-col gap-1 border-b border-border/60 pb-2 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
              <h2 id={`learn-level-${level}`} className={LABEL}>
                {label}
              </h2>
              <p className="text-sm text-muted-foreground">{about}</p>
            </div>
            <ol className="divide-y divide-border/60">
              {items.map((item) => (item.kind === 'lesson' ? renderLesson(item.row) : renderPlanned(item.info)))}
              {level === 'beginner' && renderComputerGame()}
            </ol>
          </section>
        );
      })}
    </div>
  );
}
