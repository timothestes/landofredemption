'use client';

import { TentTree } from 'lucide-react';

interface TerritoryClassPlayedBadgeProps {
  /** Screen position, in the canvas container's px, of the point just under the
   *  right end of the Territory's label. */
  x: number;
  y: number;
  isTouch: boolean;
  /** True for the badge on the opponent's Territory. */
  opponent?: boolean;
}

const LABEL = 'Territory class Enhancement played this turn';

/**
 * Shown on a Territory once its player has played their one territory class
 * Enhancement for the turn (REG 11.1; see territoryClassPlayed.ts). It only
 * informs: the table does not stop a second play.
 *
 * The tent is the icon the cards themselves carry for the class. Presses pass
 * through to the cards underneath.
 */
export function TerritoryClassPlayedBadge({ x, y, isTouch, opponent }: TerritoryClassPlayedBadgeProps) {
  return (
    <div
      role="status"
      data-testid={opponent ? 'opponent-territory-class-played' : 'territory-class-played'}
      title={LABEL}
      aria-label={LABEL}
      className="pointer-events-none absolute flex items-center gap-1.5 rounded-md border border-[var(--gf-border)] bg-[rgba(var(--gf-panel-rgb),0.92)] px-2 text-[var(--gf-text-bright)]"
      style={{
        left: x - 4,
        top: y + 4,
        transform: 'translateX(-100%)',
        height: isTouch ? 24 : 20,
        zIndex: 40,
      }}
    >
      <TentTree size={isTouch ? 14 : 12} className="text-[var(--gf-accent)]" />
      <span
        style={{
          fontFamily: 'var(--font-cinzel), Georgia, serif',
          fontSize: isTouch ? 10 : 9,
          letterSpacing: '0.06em',
          textTransform: 'uppercase',
          whiteSpace: 'nowrap',
        }}
      >
        TC played
      </span>
    </div>
  );
}
