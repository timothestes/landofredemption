'use client';

import { Lock } from 'lucide-react';

interface RestrictedThisTurnProps {
  /** The card that does it, by now mostly in a discard pile. */
  name: string;
  imageUrl: string;
  /** "playing Enhancements, except on a lone priest" */
  from: string;
  size: number;
  onPointerEnter: (e: React.PointerEvent) => void;
  onPointerLeave: () => void;
}

/**
 * A restrict that lasts until the turn ends, beside whose turn it is: the card's
 * picture with the light lock a card that restricts has on the table. Glory of
 * the Lord is discarded as soon as it is played, so the table has no card left
 * to carry that lock. Pointing at it shows the card and outlines what it locks.
 */
export function RestrictedThisTurn({ name, imageUrl, from, size, onPointerEnter, onPointerLeave }: RestrictedThisTurnProps) {
  return (
    <div
      role="status"
      data-testid="restricted-this-turn"
      aria-label={`${name} restricts players from ${from}, this turn`}
      className="pointer-events-auto relative shrink-0 rounded-md"
      style={{ width: size, height: size, border: '1px solid #8db8ea', boxShadow: '0 2px 8px rgba(0, 0, 0, 0.5)' }}
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
    >
      {/* The art, without the card's frame and text. */}
      <div className="h-full w-full rounded-[5px]" style={{ backgroundImage: `url("${imageUrl}")`, backgroundSize: '125% auto', backgroundPosition: '50% 24%' }} />
      <span
        className="absolute flex items-center justify-center rounded-full"
        style={{ right: -6, bottom: -6, width: 20, height: 20, background: '#cfd9e6', color: '#10141c', border: '1px solid #10141c' }}
      >
        <Lock size={12} strokeWidth={2.75} aria-hidden />
      </span>
    </div>
  );
}
