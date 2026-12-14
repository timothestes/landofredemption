'use client';

import { LayoutGrid } from 'lucide-react';

interface OrganizeTerritoryButtonProps {
  /** Screen position of the Territory corner the button sits in, in the canvas
   *  container's px: bottom-right for mine, top-left for the opponent's. */
  x: number;
  y: number;
  isTouch: boolean;
  onClick: () => void;
  /** True for the button on the opponent's Territory. Theirs is drawn turned
   *  round, so the matching corner is the top-left. */
  opponent?: boolean;
  /** True while a card is being dragged (and until the drop lands). The button
   *  looks the same but takes no presses, so a second finger or a fast click
   *  can't pull the moving card back into Territory. */
  inert?: boolean;
}

/** Inset from the Territory corner. */
const INSET = 6;

/**
 * Small "Organize" button tucked into a corner of a Territory
 * (the player's own in Goldfish and online games, the opponent's online). The
 * caller converts the corner from virtual to screen px with `virtualToScreen`,
 * so the button follows the board camera on phones.
 */
export function OrganizeTerritoryButton({ x, y, isTouch, onClick, opponent, inert }: OrganizeTerritoryButtonProps) {
  const label = opponent ? "Organize opponent's Territory" : 'Organize Territory';
  return (
    <button
      type="button"
      data-testid={opponent ? 'organize-opponent-territory' : 'organize-territory'}
      onClick={onClick}
      onContextMenu={(e) => e.preventDefault()}
      title={label}
      aria-label={label}
      className="absolute flex items-center gap-1.5 rounded-md border border-[var(--gf-border)] bg-[rgba(var(--gf-panel-rgb),0.92)] px-2.5 text-[var(--gf-text)] transition-colors hover:border-[var(--gf-accent)] hover:text-[var(--gf-text-bright)]"
      style={{
        left: opponent ? x + INSET : x - INSET,
        top: opponent ? y + INSET : y - INSET,
        transform: opponent ? undefined : 'translate(-100%, -100%)',
        height: isTouch ? 44 : 26,
        zIndex: 40,
        pointerEvents: inert ? 'none' : undefined,
      }}
    >
      <LayoutGrid size={isTouch ? 16 : 13} />
      <span
        style={{
          fontFamily: 'var(--font-cinzel), Georgia, serif',
          fontSize: isTouch ? 11 : 9,
          letterSpacing: '0.06em',
          textTransform: 'uppercase',
        }}
      >
        Organize
      </span>
    </button>
  );
}
