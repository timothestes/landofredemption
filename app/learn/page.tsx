import type { Metadata } from 'next';
import TopNav from '@/components/top-nav';
import SiteFooter from '@/components/site-footer';
import { PlayComputer } from '@/app/play/components/PlayComputer';
import LearnMascot from './LearnMascot';
import LearnStart from './LearnStart';
import { COURSE, LESSON_LIST, PLANNED_LIST } from './lessons/registry';

export const metadata: Metadata = {
  title: 'Learn to Play',
  description:
    'Never played Redemption? Learn on the real table with guided lessons in your browser, from your first battle to building a deck. No account needed.',
  alternates: { canonical: '/learn' },
};

export default function LearnPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <TopNav />
      <div className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:py-10">
        <h1 className="font-cinzel text-3xl font-bold tracking-tight sm:text-4xl">Learn to play</h1>

        <div className="mt-6 grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-8 sm:mt-10 sm:gap-x-12 sm:gap-y-10">
          {/* Beside the outline on a wider screen he stays in view as it scrolls. */}
          <LearnMascot className="w-28 sm:sticky sm:top-24 sm:row-span-2 sm:w-56 sm:self-start" />
          <div className="sm:self-end">
            <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-muted-foreground">
              A course in {COURSE.length} lessons, taught by BaboonyTim
            </p>
            <p className="mt-2 text-xl font-semibold sm:text-2xl">Never played Redemption?</p>
            <p className="mt-2 max-w-md text-muted-foreground sm:text-lg">
              Learn by playing on the real table. BaboonyTim walks you through each step, from your first battle
              to building your own deck.
            </p>
            <p className="mt-3 text-sm text-muted-foreground">
              No account needed. On a phone, hold it sideways.
            </p>
          </div>
          {/* On a phone the outline runs the full width under both columns. The
              lessons are handed over as plain rows, so the page does not send
              their scripts to the browser. */}
          <div className="col-span-2 sm:col-span-1 sm:col-start-2 sm:max-w-xl sm:self-start">
            <LearnStart lessons={LESSON_LIST} planned={PLANNED_LIST} />
            <div className="mt-10">
              <PlayComputer small />
            </div>
          </div>
        </div>
      </div>
      <SiteFooter />
    </div>
  );
}
