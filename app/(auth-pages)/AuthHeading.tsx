import type { ReactNode } from 'react';
import type { TimMood } from '@/app/learn/components/baboonyTimFrames';
import AuthMascot from './AuthMascot';

/**
 * The top of an auth page's card: its title, the line under it (`children`),
 * and BaboonyTim. He sits beside the title, so the form below keeps its place
 * on the screen. Only a wide screen that is also tall enough puts him above
 * the title: 940px shows the Sign in and Sign up buttons whole with him on
 * top, and on a laptop he would push them under the fold. `idle` is his face until
 * a field is entered.
 */
export function AuthHeading({ title, idle, children }: { title: string; idle?: TimMood; children: ReactNode }) {
  return (
    <div className="mb-6 flex flex-row-reverse items-center justify-between gap-4 sm:[@media(min-height:940px)]:flex-col sm:[@media(min-height:940px)]:items-stretch sm:[@media(min-height:940px)]:gap-5">
      <AuthMascot idle={idle} className="w-20 sm:[@media(min-height:940px)]:w-32 sm:[@media(min-height:940px)]:self-center" />
      <div>
        <h1 className="font-cinzel text-2xl font-bold tracking-tight sm:text-3xl mb-3 text-foreground">{title}</h1>
        {/* Beside him the line is short: it may wrap, but not in the middle of a link. */}
        <p className="text-sm text-muted-foreground [&_a]:whitespace-nowrap">{children}</p>
      </div>
    </div>
  );
}
