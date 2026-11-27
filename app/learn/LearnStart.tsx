'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check } from 'lucide-react';
import { lessonRows, type LessonInfo, type LessonRow } from './lessonList';
import { isLessonDone } from './lessonProgress';
import { canOfferContinue, readSavedPosition } from './runner/lessonResume';
import { continueLesson, startLesson } from './startLesson';

const PRIMARY =
  'inline-flex min-h-11 w-full items-center justify-center rounded-md bg-primary px-6 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-70 sm:w-auto';
const QUIET =
  'inline-flex min-h-11 items-center text-sm text-muted-foreground underline underline-offset-2 transition-colors hover:text-foreground disabled:opacity-70 [@media(pointer:fine)]:sm:min-h-0';

/**
 * The lessons on /learn: a numbered row for each, saying what it teaches, how
 * long it takes and whether it is done. The first unfinished lesson carries
 * the page's one primary button. No lesson is locked: a later one says which
 * lesson is best taken first and can still be started. A lesson left part-way
 * a short while ago offers the way back into it.
 */
export default function LearnStart({ lessons }: { lessons: LessonInfo[] }) {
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

  return (
    <div className="flex flex-col gap-4">
      <ol className="divide-y divide-border/60 border-t border-border/60">
        {rows.map((row) => {
          const { continueCode: code } = row;
          const starting = opening === `start:${row.id}`;
          const resuming = opening === `continue:${row.id}`;
          return (
            <li key={row.id} data-lesson-row={row.id} data-lesson-status={row.status} className="grid grid-cols-[1.25rem_1fr] gap-x-3 py-4">
              <span aria-hidden className="font-semibold tabular-nums text-muted-foreground">
                {row.number}
              </span>
              <div className="min-w-0">
                <div className="flex items-baseline justify-between gap-3">
                  <h2 className="font-semibold">
                    <span className="sr-only">Lesson {row.number}: </span>
                    {row.title}
                  </h2>
                  {row.status === 'done' && (
                    <span className="flex shrink-0 items-center gap-1 text-sm font-medium text-primary">
                      <Check className="h-4 w-4" aria-hidden />
                      Done
                    </span>
                  )}
                  {row.status === 'next' && (
                    <span className="shrink-0 text-[11px] font-medium uppercase tracking-[0.1em] text-muted-foreground">
                      Next
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-sm text-muted-foreground">{row.teaches}</p>
                <p className="text-sm text-muted-foreground">
                  About {row.minutes} minutes
                  {row.status === 'later' && row.bestAfter !== null && <>. Best after lesson {row.bestAfter}</>}
                </p>

                {row.status === 'next' ? (
                  <div className="mt-3 flex flex-col gap-x-5 gap-y-1 sm:flex-row sm:items-center">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => (code ? resume(row, code) : start(row))}
                      className={PRIMARY}
                    >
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
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => (code ? resume(row, code) : start(row))}
                    className={`${QUIET} sm:mt-1`}
                  >
                    {code
                      ? resuming ? 'Opening…' : `Continue lesson ${row.number}`
                      : starting ? 'Starting…' : row.status === 'done' ? `Play lesson ${row.number} again` : `Start lesson ${row.number}`}
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      {allDone && (
        <p className="text-sm text-muted-foreground">
          Next:{' '}
          <Link href="/goldfish" prefetch={false} className="underline underline-offset-2 hover:text-foreground">
            practice alone with a starter deck
          </Link>
          , or{' '}
          <Link href="/sign-up" className="underline underline-offset-2 hover:text-foreground">
            create an account
          </Link>{' '}
          to play other people.
        </p>
      )}
    </div>
  );
}
