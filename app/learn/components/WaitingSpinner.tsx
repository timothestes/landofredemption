'use client';

import { usePrefersReducedMotion } from './usePrefersReducedMotion';

// One turn a second. The name is the lesson's own so it cannot meet another
// stylesheet's `spin`.
const SPINNER_CSS = '@keyframes lesson-waiting-turn { to { transform: rotate(360deg); } }';

export interface WaitingSpinnerProps {
  /** Width and height in px. */
  size: number;
  /** Any CSS colour. The ring is this colour, faint, with a brighter arc of it turning round. */
  color: string;
}

/**
 * A small ring with a brighter arc that turns steadily: the lesson is waiting
 * for the opponent to do something. With motion turned down it is the same
 * ring, still, with its arc showing. It is only paint and is hidden from
 * screen readers (the words beside it say what is happening).
 */
export default function WaitingSpinner({ size, color }: WaitingSpinnerProps) {
  const reducedMotion = usePrefersReducedMotion();
  const stroke = Math.max(2, Math.round(size / 8));
  return (
    <>
      {!reducedMotion && <style>{SPINNER_CSS}</style>}
      <svg
        aria-hidden
        focusable="false"
        width={size}
        height={size}
        viewBox="0 0 24 24"
        style={{
          display: 'block',
          flexShrink: 0,
          overflow: 'visible',
          animation: reducedMotion ? undefined : 'lesson-waiting-turn 1s linear infinite',
        }}
      >
        <circle cx="12" cy="12" r="10" fill="none" stroke={color} strokeOpacity={0.25} strokeWidth={stroke * (24 / size)} />
        {/* A quarter of the ring, starting at the top. */}
        <circle
          cx="12"
          cy="12"
          r="10"
          fill="none"
          stroke={color}
          strokeWidth={stroke * (24 / size)}
          strokeLinecap="round"
          pathLength={100}
          strokeDasharray="25 75"
          transform="rotate(-90 12 12)"
        />
      </svg>
    </>
  );
}
