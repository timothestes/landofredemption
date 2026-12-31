'use client';

import { Zap } from 'lucide-react';
import type { MassEffect } from '../lib/massNegate';
import type { PreventNext } from '../lib/preventNext';
import { shortName } from '../lib/lostSouls';
import { placeLines, type Box } from '../utils/battleLines';

interface PreventNextBadgeProps {
  /** What is working on this side, oldest first. */
  effects: { cardName: string; effect: PreventNext | MassEffect }[];
  /** This side of the battle, under the header line, and what lies there: the
   *  lines keep off it. Both in the canvas container's px. */
  area: Box;
  taken: readonly Box[];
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
      .replace('opponent’s', whose);
  }
  const what = [effect.byOpponent && whose, 'next', effect.color !== 'opposite' && effect.color, effect.enhancement ? 'Enhancement' : 'card'].filter(Boolean).join(' ');
  return `${effect.sure ? 'prevents' : 'may prevent'} ${what}`;
}

let canvas: CanvasRenderingContext2D | null = null;
const widths = new Map<string, number>();
/** Width of the text in the lines' own font. */
function measure(text: string): number {
  canvas ??= document.createElement('canvas').getContext('2d')!;
  canvas.font = `500 11px ${getComputedStyle(document.body).fontFamily}`;
  const key = `${canvas.font}|${text}`;
  if (!widths.has(key)) widths.set(key, canvas.measureText(text).width);
  return widths.get(key)!;
}

/**
 * Shown on a side of the battle while a card there is waiting to prevent the
 * next card (see preventNext.ts), or stops a whole group of cards (see
 * massNegate.ts): the card, and what it stops. Nothing is shown for a group
 * that cannot be put in words. The first goes when it lands on a card; both go
 * when their own card is negated. Each line stands as close to the top outer
 * corner as the cards allow. Presses pass through.
 */
export function PreventNextBadge({ effects, area, taken, isTouch, opponent = false, spectator = false }: PreventNextBadgeProps) {
  const shown = effects.filter(({ effect }) => !('verb' in effect) || effect.label);
  const icon = isTouch ? 14 : 13;
  const lines = placeLines(
    shown.map(({ cardName, effect }) => `${shortName(cardName)} ${label(effect, opponent, spectator)}`),
    area, taken, opponent,
    // Icon, its gap, 8px at both ends and the border.
    { measure, extra: icon + 6 + 16 + 2, rowHeight: 14, padding: 8 },
  );
  return (
    <>
      {lines.map(({ rows, x, y, width, height }, i) => (
        <div
          key={i}
          role="status"
          data-testid="prevent-next"
          className="pointer-events-none absolute flex items-center gap-1.5 rounded-md border border-[#e8a090]/70 bg-[rgba(24,8,6,0.92)] px-2 text-[#ffd9cf] transition-[left,top] duration-200 motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-90"
          style={{ left: x, top: y, width, height, zIndex: 40, borderStyle: shown[i].effect.sure ? 'solid' : 'dashed' }}
        >
          <Zap size={icon} className="shrink-0 text-[#e8a090]" />
          <span className="whitespace-nowrap text-[11px] font-medium leading-[14px]">
            {rows.map((row) => <span key={row} className="block">{row}</span>)}
          </span>
        </div>
      ))}
    </>
  );
}
