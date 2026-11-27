'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check } from 'lucide-react';
import { isLessonDone } from './lessonProgress';
import { canOfferContinue, readSavedPosition } from './runner/lessonResume';
import { FIRST_BATTLE_LESSON_ID, continueLesson, startLesson } from './startLesson';

/**
 * The button on /learn, the line that says the lesson is already done, and,
 * when a lesson was left part-way a short while ago, the way back into it.
 */
export default function LearnStart() {
  const router = useRouter();
  const [done, setDone] = useState(false);
  /** The table code of a lesson left unfinished, when there is one to go back to. */
  const [unfinishedCode, setUnfinishedCode] = useState<string | null>(null);
  const [starting, setStarting] = useState<'start' | 'continue' | null>(null);

  // Read after mount: the server cannot know what this browser has done.
  useEffect(() => {
    setDone(isLessonDone(FIRST_BATTLE_LESSON_ID));
    const saved = readSavedPosition(FIRST_BATTLE_LESSON_ID);
    setUnfinishedCode(canOfferContinue(saved, FIRST_BATTLE_LESSON_ID, Date.now()) ? saved.code : null);
  }, []);

  const start = () => {
    setStarting('start');
    startLesson((path) => router.push(path));
  };
  const primary =
    'inline-flex min-h-11 w-full items-center justify-center rounded-md bg-primary px-6 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-70 sm:w-auto';

  return (
    <div className="flex flex-col gap-3">
      {done && (
        <p className="flex items-center gap-1.5 text-sm font-medium text-primary">
          <Check className="h-4 w-4" aria-hidden />
          You finished this lesson.
        </p>
      )}
      {unfinishedCode ? (
        <div className="flex flex-col gap-x-5 gap-y-1 sm:flex-row sm:items-center">
          <button
            type="button"
            disabled={starting !== null}
            onClick={() => {
              setStarting('continue');
              continueLesson((path) => router.push(path), unfinishedCode);
            }}
            className={primary}
          >
            {starting === 'continue' ? 'Opening…' : 'Continue the lesson'}
          </button>
          <button
            type="button"
            disabled={starting !== null}
            onClick={start}
            className="inline-flex min-h-11 items-center justify-center text-sm text-muted-foreground underline underline-offset-2 transition-colors hover:text-foreground disabled:opacity-70 sm:min-h-0"
          >
            {starting === 'start' ? 'Starting…' : 'Start from the beginning'}
          </button>
        </div>
      ) : (
        <button type="button" disabled={starting !== null} onClick={start} className={`${primary} sm:self-start`}>
          {starting === 'start' ? 'Starting…' : done ? 'Play the lesson again' : 'Start the lesson'}
        </button>
      )}
      {done && (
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
