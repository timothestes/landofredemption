'use client';

import { ShieldBan } from 'lucide-react';
import type { PreventNext } from '../lib/preventNext';

interface PreventNextBadgeProps {
  /** The prevents waiting on this side, oldest first. */
  waiting: { cardName: string; prevent: PreventNext }[];
  /** Screen position, in the canvas container's px, of the top outer corner of
   *  this side of the battle. */
  x: number;
  y: number;
  isTouch: boolean;
  /** True for the opponent's side, which is on the left. */
  opponent?: boolean;
  spectator?: boolean;
}

function label({ prevent }: PreventNextBadgeProps['waiting'][number], opponent: boolean, spectator: boolean): string {
  const whose = prevent.byOpponent ? (opponent && !spectator ? 'your' : 'opponent’s') : '';
  const what = [whose, 'next', prevent.color, prevent.enhancement ? 'Enhancement' : 'card'].filter(Boolean).join(' ');
  return `${prevent.sure ? 'Prevents' : 'May prevent'} ${what}`;
}

/**
 * Shown on a side of the battle while a card there is waiting to prevent the
 * next card (see preventNext.ts). It goes when the prevent lands on a card, or
 * when its own card is negated. Presses pass through to the cards underneath.
 */
export function PreventNextBadge({ waiting, x, y, isTouch, opponent = false, spectator = false }: PreventNextBadgeProps) {
  return (
    <div
      className="pointer-events-none absolute flex flex-col gap-1"
      style={{
        left: x,
        top: y,
        alignItems: opponent ? 'flex-start' : 'flex-end',
        transform: opponent ? undefined : 'translateX(-100%)',
        zIndex: 40,
      }}
    >
      {waiting.map((one, i) => (
        <div
          key={i}
          role="status"
          data-testid="prevent-next"
          title={one.cardName}
          className="flex items-center gap-1.5 rounded-md border border-[#e8a090]/70 bg-[rgba(24,8,6,0.92)] px-2 text-[#ffd9cf] motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-90"
          style={{ height: isTouch ? 24 : 22, borderStyle: one.prevent.sure ? 'solid' : 'dashed' }}
        >
          <ShieldBan size={isTouch ? 14 : 13} className="shrink-0 text-[#e8a090]" />
          <span className="whitespace-nowrap text-[11px] font-medium">{label(one, opponent, spectator)}</span>
        </div>
      ))}
    </div>
  );
}
