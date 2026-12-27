'use client';

import { ShieldBan } from 'lucide-react';
import type { MassEffect } from '../lib/massNegate';
import type { PreventNext } from '../lib/preventNext';

interface PreventNextBadgeProps {
  /** What is working on this side, oldest first. */
  effects: { cardName: string; effect: PreventNext | MassEffect }[];
  /** Screen position, in the canvas container's px, of the top outer corner of
   *  this side of the battle. */
  x: number;
  y: number;
  isTouch: boolean;
  /** True for the opponent's side, which is on the left. */
  opponent?: boolean;
  spectator?: boolean;
}

function label(effect: PreventNext | MassEffect, opponent: boolean, spectator: boolean): string {
  // On the opponent's side, "opponent's" is the viewer.
  const whose = opponent && !spectator ? 'your' : 'opponent’s';
  if ('verb' in effect) {
    return `${effect.sure ? '' : 'may '}${effect.verb}${effect.sure ? 's' : ''} ${effect.label}`
      .replace('opponent’s', whose).replace(/^./, (c) => c.toUpperCase());
  }
  const what = [effect.byOpponent && whose, 'next', effect.color !== 'opposite' && effect.color, effect.enhancement ? 'Enhancement' : 'card'].filter(Boolean).join(' ');
  return `${effect.sure ? 'Prevents' : 'May prevent'} ${what}`;
}

/**
 * Shown on a side of the battle while a card there is waiting to prevent the
 * next card (see preventNext.ts), or stops a whole group of cards (see
 * massNegate.ts). The first goes when it lands on a card; both go when their
 * own card is negated. Presses pass through to the cards underneath.
 */
export function PreventNextBadge({ effects, x, y, isTouch, opponent = false, spectator = false }: PreventNextBadgeProps) {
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
      {effects.map((one, i) => (
        <div
          key={i}
          role="status"
          data-testid="prevent-next"
          title={one.cardName}
          className="flex items-center gap-1.5 rounded-md border border-[#e8a090]/70 bg-[rgba(24,8,6,0.92)] px-2 text-[#ffd9cf] motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-90"
          style={{ height: isTouch ? 24 : 22, borderStyle: one.effect.sure ? 'solid' : 'dashed' }}
        >
          <ShieldBan size={isTouch ? 14 : 13} className="shrink-0 text-[#e8a090]" />
          <span className="whitespace-nowrap text-[11px] font-medium">{label(one.effect, opponent, spectator)}</span>
        </div>
      ))}
    </div>
  );
}
