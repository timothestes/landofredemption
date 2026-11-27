'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useInputMode } from '@/app/shared/hooks/useInputMode';
import BaboonyTim, { type TimMood } from './BaboonyTim';
import { charsShownAt, planSpeech } from './baboonyTimMotion';
import { isCompactViewport, placeTutorBubble, type Rect } from './tutorBubblePlacement';
import { usePrefersReducedMotion } from './usePrefersReducedMotion';
import { useViewportSize } from './useViewportSize';

/** Above the table, its toasts and banners (800); below its result modal (900) and dialogs (1000). */
export const TUTOR_BUBBLE_Z = 850;

/** The play table's turn bar, which the bubble sits under when no `bounds` is given. */
const TURN_BAR_PX = 48;

/** The text on screen is brought up to date this often. How fast it appears is in planSpeech. */
const TYPE_MS = 60;

export interface TutorBubbleProps {
  /** What Tim says. One or two short sentences. */
  text: string;
  /** Default `happy`. */
  mood?: TimMood;
  /** Page rect of the card, zone or control this bubble points at. The bubble never covers it. */
  targetRect?: Rect | null;
  /** Page rects the bubble must also keep off: the learner's hand, the open battle zone. */
  avoidRects?: Rect[];
  /**
   * The page rect the bubble may use. Default: the whole viewport below the
   * turn bar. Pass the table's own rect when a side panel is open.
   */
  bounds?: Rect | null;
  /** `say` steps pass this and get a Next button. `do` steps leave it out. */
  onNext?: () => void;
  /** Default "Next". */
  nextLabel?: string;
  /**
   * How Tim takes the line: `cheer` when the learner has just done what was
   * asked, `oops` when a move was refused. Left out, he gives a small pop, as
   * he does for every new line.
   */
  reaction?: 'cheer' | 'oops';
  /**
   * For the one moment the table puts a full-screen sheet up (the soul
   * chooser on a phone): sit above it, and squeeze into whatever strip it
   * leaves. `zIndex` defaults to TUTOR_BUBBLE_Z; `margin` and `clearance` to
   * the placement's own defaults (see tutorBubblePlacement).
   */
  zIndex?: number;
  margin?: number;
  clearance?: number;
}

/** The text so far, and whether all of it is showing. */
function useTypedText(text: string, instant: boolean) {
  const [count, setCount] = useState(0);
  const [typing, setTyping] = useState(text);
  if (typing !== text) {
    setTyping(text);
    setCount(0);
  }
  const done = instant || count >= text.length;

  // The same plan times Tim's mouth and his bob, so the words appear as he says them.
  useEffect(() => {
    if (done) return;
    const plan = planSpeech(text);
    const start = performance.now();
    const id = setInterval(() => setCount(charsShownAt(plan, performance.now() - start)), TYPE_MS);
    return () => clearInterval(id);
  }, [done, text]);

  return { shown: done ? text : text.slice(0, count), done, finish: () => setCount(text.length) };
}

/**
 * Baboony Tim's speech bubble: a DOM overlay for the play table. It measures
 * itself and picks a spot clear of what it is pointing at (see
 * tutorBubblePlacement). To say the same line twice in a row, give it a new
 * `key` so the text types out again.
 */
export default function TutorBubble({
  text,
  mood = 'happy',
  targetRect = null,
  avoidRects,
  bounds = null,
  onNext,
  nextLabel = 'Next',
  reaction,
  zIndex = TUTOR_BUBBLE_Z,
  margin,
  clearance,
}: TutorBubbleProps) {
  const reducedMotion = usePrefersReducedMotion();
  const isTouch = useInputMode() === 'touch';
  const { shown, done, finish } = useTypedText(text, reducedMotion);

  const ref = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const viewport = useViewportSize();
  const [nextHover, setNextHover] = useState(false);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const next = { width: el.offsetWidth, height: el.offsetHeight };
      setSize((prev) => (prev && prev.width === next.width && prev.height === next.height ? prev : next));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const compact = viewport ? isCompactViewport(viewport.width, viewport.height) : false;
  const area: Rect | null =
    bounds ??
    (viewport
      ? { left: 0, top: TURN_BAR_PX, width: viewport.width, height: viewport.height - TURN_BAR_PX }
      : null);
  const placement =
    size && area
      ? placeTutorBubble({ bounds: area, bubble: size, target: targetRect, avoid: avoidRects ?? [], margin, clearance })
      : null;

  // He points once he has finished talking: the pointing pose has one mouth.
  const pointing = Boolean(targetRect) && done;
  const targetIsLeft =
    targetRect && placement && size
      ? targetRect.left + targetRect.width / 2 < placement.left + size.width / 2
      : false;

  const handleNext = () => {
    if (!done) finish();
    else onNext?.();
  };

  return (
    <div
      ref={ref}
      role="status"
      data-lesson-bubble={placement?.spot ?? ''}
      onClick={done ? undefined : finish}
      style={{
        position: 'fixed',
        left: placement?.left,
        top: placement?.top,
        visibility: placement ? 'visible' : 'hidden',
        zIndex,
        boxSizing: 'border-box',
        // On a phone the table has little room: a short line gets a short bubble.
        width: compact ? 'max-content' : 'min(500px, calc(100vw - 24px))',
        maxWidth: 'min(500px, calc(100vw - 24px))',
        display: 'flex',
        alignItems: 'center',
        gap: compact ? 10 : 14,
        padding: compact ? '6px 10px 6px 6px' : '12px 16px 12px 10px',
        background: 'rgba(var(--gf-bg-dark-rgb), 0.97)',
        border: '1px solid rgba(var(--gf-accent-rgb), 0.4)',
        borderRadius: 10,
        boxShadow: '0 8px 32px rgba(0,0,0,0.55), 0 0 0 1px rgba(var(--gf-accent-rgb), 0.08)',
        transition: placement && !reducedMotion ? 'left 0.2s ease-out, top 0.2s ease-out' : undefined,
      }}
    >
      <BaboonyTim
        variant={compact ? 'head' : 'body'}
        mood={mood}
        talking={!done}
        saying={text}
        gesture={reaction ?? 'pop'}
        gestureKey={text}
        pointing={pointing}
        flip={pointing && targetIsLeft}
        size={compact ? 64 : 132}
      />

      <div
        style={{
          flex: 1,
          minWidth: 0,
          display: 'flex',
          flexDirection: compact ? 'row' : 'column',
          alignItems: compact ? 'center' : 'stretch',
          gap: compact ? 8 : 10,
        }}
      >
        {/* The whole line is laid out unseen so the bubble keeps one size while it types. */}
        <p
          style={{
            position: 'relative',
            flex: 1,
            margin: 0,
            fontFamily: 'Georgia, serif',
            fontSize: compact ? 16 : 19,
            lineHeight: 1.4,
            color: 'transparent',
          }}
        >
          {text}
          <span
            aria-hidden
            style={{ position: 'absolute', inset: 0, color: 'var(--gf-text-bright)' }}
          >
            {shown}
          </span>
        </p>

        {onNext && (
          <button
            type="button"
            data-lesson-next
            onClick={(e) => {
              e.stopPropagation();
              handleNext();
            }}
            onMouseEnter={() => setNextHover(true)}
            onMouseLeave={() => setNextHover(false)}
            style={{
              alignSelf: compact ? 'center' : 'flex-end',
              flexShrink: 0,
              padding: '6px 16px',
              minHeight: isTouch || compact ? 44 : 32,
              borderRadius: 4,
              border: `1px solid rgba(var(--gf-accent-rgb), ${nextHover ? 0.75 : 0.45})`,
              background: `rgba(var(--gf-accent-rgb), ${nextHover ? 0.3 : 0.15})`,
              color: 'var(--gf-text-bright)',
              fontFamily: 'var(--font-cinzel), Georgia, serif',
              fontSize: compact ? 13 : 14,
              fontWeight: 700,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              whiteSpace: 'nowrap',
              cursor: 'pointer',
              transition: 'background 0.14s, border-color 0.14s',
            }}
          >
            {nextLabel}
          </button>
        )}
      </div>
    </div>
  );
}
