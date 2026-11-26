'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check } from 'lucide-react';
import { isLessonDone } from './lessonProgress';
import { FIRST_BATTLE_LESSON_ID, startLesson } from './startLesson';

/** The one button on /learn, and the line that says the lesson is already done. */
export default function LearnStart() {
  const router = useRouter();
  const [done, setDone] = useState(false);
  const [starting, setStarting] = useState(false);

  // Read after mount: the server cannot know what this browser has finished.
  useEffect(() => {
    setDone(isLessonDone(FIRST_BATTLE_LESSON_ID));
  }, []);

  return (
    <div className="flex flex-col gap-3">
      {done && (
        <p className="flex items-center gap-1.5 text-sm font-medium text-primary">
          <Check className="h-4 w-4" aria-hidden />
          You finished this lesson.
        </p>
      )}
      <button
        type="button"
        disabled={starting}
        onClick={() => {
          setStarting(true);
          startLesson((path) => router.push(path));
        }}
        className="inline-flex min-h-11 w-full items-center justify-center rounded-md bg-primary px-6 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-70 sm:w-auto sm:self-start"
      >
        {starting ? 'Starting…' : done ? 'Play the lesson again' : 'Start the lesson'}
      </button>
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
