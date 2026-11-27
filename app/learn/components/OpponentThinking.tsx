'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { placeOpponentThinking } from './opponentThinkingPlacement';
import { TUTOR_BUBBLE_Z } from './TutorBubble';
import type { Rect } from './tutorBubblePlacement';
import { usePrefersReducedMotion } from './usePrefersReducedMotion';

/** Over the table, its toasts and the highlight's dim; under the speech bubble. */
const THINKING_Z = TUTOR_BUBBLE_Z - 5;

// The dots brighten one after another, about once every 1.3 seconds: slow
// enough to read as waiting, not as an alarm.
const MOTION_CSS = `
@keyframes lesson-thinking-dot { 0%, 70%, 100% { opacity: 0.3; } 35% { opacity: 1; } }
@keyframes lesson-thinking-in { from { opacity: 0; } to { opacity: 1; } }
`;

export interface OpponentThinkingProps {
  /** Where it may look for room: the opponent's half of the playing field. Null until measured. */
  bounds: Rect | null;
  /** Places kept for it, best first (see opponentThinkingPlacement). */
  slots: Rect[];
  /** The opponent's hand strip. */
  hand: Rect | null;
  /** Never covered: what Tim points at, his bubble, the battle zone, the table's own buttons. */
  keepOff: Rect[];
  /** Kept off when there is room: the opponent's cards. */
  cards: Rect[];
  /** Default "Opponent is thinking". */
  label?: string;
}

/**
 * A small note on the opponent's side of the table that they are about to do
 * something, shown while the lesson waits for the scripted opponent to act.
 * It is only paint: it takes no clicks or taps.
 */
export default function OpponentThinking({
  bounds,
  slots,
  hand,
  keepOff,
  cards,
  label = 'Opponent is thinking',
}: OpponentThinkingProps) {
  const reducedMotion = usePrefersReducedMotion();
  const ref = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  /** Where it was last put, and the layout that was for: it stays put while it can. */
  const placed = useRef<{ layout: string; left: number; top: number } | null>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const next = { width: el.offsetWidth, height: el.offsetHeight };
    setSize((prev) => (prev && prev.width === next.width && prev.height === next.height ? prev : next));
  }, [label]);

  let placement: ReturnType<typeof placeOpponentThinking> | null = null;
  if (size && bounds) {
    // A new table size or a new note is a new start.
    const layout = JSON.stringify([bounds, size]);
    const previous = placed.current?.layout === layout ? placed.current : null;
    placement = placeOpponentThinking({ bounds, size, slots, hand, keepOff, cards, previous });
    placed.current = placement.clear ? { layout, left: placement.left, top: placement.top } : null;
  }
  const visible = placement !== null && placement.clear;

  return (
    <>
      {!reducedMotion && <style>{MOTION_CSS}</style>}
      <div
        ref={ref}
        role="status"
        data-lesson-thinking
        style={{
          position: 'fixed',
          left: placement?.left ?? 0,
          top: placement?.top ?? 0,
          visibility: visible ? 'visible' : 'hidden',
          zIndex: THINKING_Z,
          pointerEvents: 'none',
          boxSizing: 'border-box',
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          height: 26,
          padding: '0 11px',
          whiteSpace: 'nowrap',
          borderRadius: 13,
          // Nearly solid: on a phone it can sit over a zone's name, which must not show through.
          background: 'rgba(var(--gf-bg-dark-rgb), 0.97)',
          border: '1px solid rgba(var(--gf-accent-rgb), 0.3)',
          boxShadow: '0 4px 16px rgba(0,0,0,0.45)',
          fontFamily: 'Georgia, serif',
          fontSize: 13,
          lineHeight: 1,
          color: 'var(--gf-text-bright)',
          animation: visible && !reducedMotion ? 'lesson-thinking-in 0.18s ease-out' : undefined,
        }}
      >
        <span>{label}</span>
        <span aria-hidden style={{ display: 'inline-flex', gap: 4 }}>
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              style={{
                width: 4,
                height: 4,
                borderRadius: '50%',
                background: 'var(--gf-accent)',
                // Still, and plainly three dots, when motion is turned down.
                opacity: reducedMotion ? 0.85 : 0.3,
                animation: reducedMotion ? undefined : `lesson-thinking-dot 1.3s ease-in-out ${i * 0.2}s infinite`,
              }}
            />
          ))}
        </span>
      </div>
    </>
  );
}
