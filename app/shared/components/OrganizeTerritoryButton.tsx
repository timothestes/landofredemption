'use client';

import { LayoutGrid } from 'lucide-react';

interface OrganizeTerritoryButtonProps {
  /** Screen x of Territory's right edge, in the canvas container's px. */
  right: number;
  /** Screen y of Territory's bottom edge, in the canvas container's px. */
  bottom: number;
  isTouch: boolean;
  onClick: () => void;
}

/** Inset from Territory's bottom-right corner. */
const INSET = 6;

/**
 * Small "Organize" button tucked into the bottom-right corner of the
 * player's own Territory (Goldfish and online games). The caller converts
 * the corner from virtual to screen px with `virtualToScreen`, so the button
 * follows the board camera on phones.
 */
export function OrganizeTerritoryButton({ right, bottom, isTouch, onClick }: OrganizeTerritoryButtonProps) {
  return (
    <button
      type="button"
      data-testid="organize-territory"
      onClick={onClick}
      onContextMenu={(e) => e.preventDefault()}
      title="Organize Territory"
      aria-label="Organize Territory"
      className="absolute flex items-center gap-1.5 rounded-md border border-[var(--gf-border)] bg-[rgba(var(--gf-panel-rgb),0.92)] px-2.5 text-[var(--gf-text)] transition-colors hover:border-[var(--gf-accent)] hover:text-[var(--gf-text-bright)]"
      style={{
        left: right - INSET,
        top: bottom - INSET,
        transform: 'translate(-100%, -100%)',
        height: isTouch ? 44 : 26,
        zIndex: 40,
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
