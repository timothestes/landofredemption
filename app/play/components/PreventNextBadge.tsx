'use client';

import { ShieldBan, ShieldOff } from 'lucide-react';
import type { MassEffect } from '../lib/massNegate';
import type { PreventNext } from '../lib/preventNext';
import { shortName } from '../lib/lostSouls';

interface PreventNextBadgeProps {
  /** What is working on this side, oldest first. */
  effects: { cardName: string; /** A Lost Soul, which is not in the battle, so its label says which. */ soul?: boolean; effect: PreventNext | MassEffect }[];
  /** Lost Souls that would be working here but are negated, and by what. */
  negated?: { key: string; souls: string[]; by: string }[];
  /** Screen position, in the canvas container's px, of the top outer corner of
   *  this side of the battle. */
  x: number;
  y: number;
  isTouch: boolean;
  /** True for the opponent's side, which is on the left. */
  opponent?: boolean;
  spectator?: boolean;
}

/**
 * Shown on a Territory while a card there negates neutral cards or Lost Souls
 * (see standingNegate.ts). It comes and goes with the card's "while". Several
 * that do the same share a line.
 */
export function StandingNegateBadge({ working, x, y, isTouch, opponent = false, spectator = false }: Pick<PreventNextBadgeProps, 'x' | 'y' | 'isTouch' | 'opponent' | 'spectator'> & {
  working: { cardName: string; effect: MassEffect }[];
}) {
  const lines = new Map<string, { names: string[]; effect: MassEffect }>();
  for (const { cardName, effect } of working) {
    const key = `${effect.sure} ${effect.label}`;
    const line = lines.get(key) ?? { names: [], effect };
    lines.set(key, line);
    const name = shortName(cardName).replace(/,.*$/, '');
    if (!line.names.includes(name)) line.names.push(name);
  }
  return (
    <div className="pointer-events-none absolute flex flex-col items-end gap-1" style={{ left: x - 4, top: y + 4, transform: 'translateX(-100%)', zIndex: 40 }}>
      {[...lines].map(([key, { names, effect }]) => (
        <div
          key={key}
          role="status"
          data-testid="standing-negate"
          className="flex items-center gap-1.5 rounded-md border border-[#e8a090]/70 bg-[rgba(24,8,6,0.92)] px-2 text-[#ffd9cf] motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-90"
          style={{ height: isTouch ? 24 : 22, borderStyle: effect.sure ? 'solid' : 'dashed' }}
        >
          <ShieldBan size={isTouch ? 14 : 13} className="shrink-0 text-[#e8a090]" />
          <span className="whitespace-nowrap text-[11px] font-medium">
            {names.join(' and ')} {effect.sure ? (names.length > 1 ? 'negate' : 'negates') : 'may negate'} {effect.label.replace('opponent’s', opponent && !spectator ? 'your' : 'opponent’s')}
          </span>
        </div>
      ))}
    </div>
  );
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
 * own card is negated. A Lost Soul's says for a few seconds what negates it.
 * Presses pass through to the cards underneath.
 */
export function PreventNextBadge({ effects, negated = [], x, y, isTouch, opponent = false, spectator = false }: PreventNextBadgeProps) {
  return (
    <div
      // On a phone the battle's buttons are close under the opponent's side: side by side there.
      className={`pointer-events-none absolute flex gap-1 ${isTouch && opponent ? 'flex-row' : 'flex-col'}`}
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
          <span className="whitespace-nowrap text-[11px] font-medium">
            {one.soul && `${shortName(one.cardName)} `}
            {one.soul ? label(one.effect, opponent, spectator).replace(/^./, (c) => c.toLowerCase()) : label(one.effect, opponent, spectator)}
          </span>
        </div>
      ))}
      {negated.map(({ key, souls, by }) => (
        <div
          key={key}
          role="status"
          data-testid="soul-negated"
          className="flex items-center gap-1.5 rounded-md border border-white/25 bg-[rgba(16,16,18,0.92)] px-2 text-white/75 animate-out fade-out"
          style={{ height: isTouch ? 24 : 22, animationDelay: '6s', animationDuration: '500ms', animationFillMode: 'forwards' }}
        >
          <ShieldOff size={isTouch ? 14 : 13} className="shrink-0" />
          <span className="whitespace-nowrap text-[11px] font-medium">{souls.join(' and ')} {souls.length > 1 ? 'are' : 'is'} negated by {by}</span>
        </div>
      ))}
    </div>
  );
}
