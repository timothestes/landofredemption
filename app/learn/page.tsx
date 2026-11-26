import type { Metadata } from 'next';
import TopNav from '@/components/top-nav';
import SiteFooter from '@/components/site-footer';
import { DOCS } from '@/lib/resources';
import BaboonyTim from './components/BaboonyTim';
import LearnStart from './LearnStart';

export const metadata: Metadata = {
  title: 'Learn to Play',
  description:
    'Never played Redemption? Play a short guided first battle in your browser. About five minutes, no account needed.',
  alternates: { canonical: '/learn' },
};

const DOC_LINK =
  'inline-flex min-h-11 items-center underline underline-offset-2 transition-colors hover:text-foreground sm:min-h-0';

export default function LearnPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <TopNav />
      <div className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:py-10">
        <h1 className="font-cinzel text-3xl font-bold tracking-tight sm:text-4xl">Learn to play</h1>

        <div className="mt-6 grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-5 sm:mt-10 sm:gap-x-10">
          <BaboonyTim variant="standing" className="w-28 sm:row-span-2 sm:w-56" />
          <div className="sm:self-end">
            <p className="text-xl font-semibold sm:text-2xl">Never played Redemption?</p>
            <p className="mt-2 max-w-md text-muted-foreground sm:text-lg">
              Play a short first battle on the real table. Baboony Tim walks you through each step.
            </p>
            <p className="mt-3 text-sm text-muted-foreground">
              About 5 minutes. No account needed. On a phone, hold it sideways.
            </p>
          </div>
          {/* On a phone the button runs the full width under both columns. */}
          <div className="col-span-2 sm:col-span-1 sm:col-start-2 sm:self-start">
            <LearnStart />
          </div>
        </div>

        <div className="mt-10 flex flex-wrap items-baseline gap-x-4 gap-y-1 border-t border-border/60 pt-5 text-sm text-muted-foreground sm:mt-16">
          <span className="basis-full text-[11px] font-medium uppercase tracking-[0.1em] sm:basis-auto">
            Already know the game?
          </span>
          <a href={DOCS.reg} target="_blank" rel="noopener noreferrer" className={DOC_LINK}>
            Rules (REG)
          </a>
          <a href={DOCS.deckBuildingRules} target="_blank" rel="noopener noreferrer" className={DOC_LINK}>
            Deck building rules
          </a>
        </div>
      </div>
      <SiteFooter />
    </div>
  );
}
