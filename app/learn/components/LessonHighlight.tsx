'use client';

import { useEffect, useRef, useState } from 'react';
import { useInputMode } from '@/app/shared/hooks/useInputMode';
import type { LessonCanvasHandle } from '@/app/play/lesson/lessonCanvasHandle';
import type { ResolvedTarget } from '../runner/lessonRunner';
import { TUTOR_BUBBLE_Z } from './TutorBubble';
import type { Rect } from './tutorBubblePlacement';
import { usePrefersReducedMotion } from './usePrefersReducedMotion';

/** Just under the speech bubble, over the table and its toasts. */
const HIGHLIGHT_Z = TUTOR_BUBBLE_Z - 10;
/** Space between the thing and its ring. */
const RING_GAP = 4;
/** A control can appear or move with no signal from the canvas (a battle
 *  button mounting, a panel sliding), so rects are also re-read this often. */
const RECHECK_MS = 250;

const sameRect = (a: Rect | null, b: Rect | null) =>
  a === b ||
  (!!a && !!b &&
    Math.abs(a.left - b.left) < 0.5 && Math.abs(a.top - b.top) < 0.5 &&
    Math.abs(a.width - b.width) < 0.5 && Math.abs(a.height - b.height) < 0.5);

/**
 * A value measured off the table, kept up to date: `measure` runs again
 * whenever the canvas says rects may have moved, on a window resize, and a
 * few times a second besides. `same` decides whether a new reading is news.
 */
export function useFollowed<T>(
  canvas: LessonCanvasHandle | null,
  measure: () => T,
  same: (a: T, b: T) => boolean,
): T {
  const measureRef = useRef(measure);
  measureRef.current = measure;
  const sameRef = useRef(same);
  sameRef.current = same;
  const [value, setValue] = useState<T>(() => measure());

  useEffect(() => {
    const read = () => {
      const next = measureRef.current();
      setValue((prev) => (sameRef.current(prev, next) ? prev : next));
    };
    read();
    const unsubscribe = canvas?.subscribe(read);
    window.addEventListener('resize', read);
    const timer = setInterval(read, RECHECK_MS);
    return () => {
      unsubscribe?.();
      window.removeEventListener('resize', read);
      clearInterval(timer);
    };
  }, [canvas]);

  // The effect above only re-reads on a signal. A new `measure` (a new
  // target) is read at once, so the ring never sits on the last target.
  const fresh = measure();
  const current = same(value, fresh) ? value : fresh;
  useEffect(() => {
    setValue((prev) => (sameRef.current(prev, current) ? prev : current));
  }, [current]);
  return current;
}

/** Where a lesson target is on screen right now, in viewport coordinates. */
export function measureLessonTarget(target: ResolvedTarget | null, canvas: LessonCanvasHandle | null): Rect | null {
  if (!target || typeof document === 'undefined') return null;
  if (target.kind === 'control') {
    const el = document.querySelector(`[data-lesson-target="${target.control}"]`);
    if (!el) return null;
    const box = el.getBoundingClientRect();
    return box.width > 0 && box.height > 0 ? { left: box.left, top: box.top, width: box.width, height: box.height } : null;
  }
  if (!canvas) return null;
  if (target.kind === 'cards') {
    // One box around every one of the cards that is drawn on the table.
    const rects = target.cardIds.flatMap((id) => canvas.getCardRect(id) ?? []);
    if (rects.length === 0) return null;
    const left = Math.min(...rects.map((r) => r.x));
    const top = Math.min(...rects.map((r) => r.y));
    const right = Math.max(...rects.map((r) => r.x + r.width));
    const bottom = Math.max(...rects.map((r) => r.y + r.height));
    return { left: left - window.scrollX, top: top - window.scrollY, width: right - left, height: bottom - top };
  }
  // Not measured yet: the canvas handle has no rect for the banner so far.
  if (target.kind === 'battleBanner') return null;
  const rect =
    target.kind === 'card' ? canvas.getCardRect(target.cardId)
      : target.kind === 'battleTotals' ? canvas.getBattleTotalsRect()
      : canvas.getZoneRect(target.zone, target.seat);
  // The handle answers in page coordinates; the overlay is fixed to the viewport.
  return rect
    ? { left: rect.x - window.scrollX, top: rect.y - window.scrollY, width: rect.width, height: rect.height }
    : null;
}

function isOnScreen(rect: Rect): boolean {
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  return cx >= 0 && cy >= 0 && cx <= window.innerWidth && cy <= window.innerHeight;
}

/**
 * The rect of the thing Tim is pointing at, following it as it moves: through
 * the canvas handle for a card or a zone, through its `data-lesson-target`
 * element for a control. Null when there is no target, or it cannot be seen
 * (a card inside a pile).
 *
 * On touch the camera pans and zooms, so the target can be off screen when
 * Tim starts to point at it; the whole board is brought back first. That
 * happens once per `occasion` (pass something that changes each time Tim
 * says a new line) and only then: a learner who pans away while he is still
 * on the same line is left alone.
 */
export function useLessonTargetRect(
  target: ResolvedTarget | null,
  canvas: LessonCanvasHandle | null,
  occasion: string,
): Rect | null {
  const isTouch = useInputMode() === 'touch';
  const rect = useFollowed(canvas, () => measureLessonTarget(target, canvas), sameRect);

  // The occasion still waiting for its first sight of the target.
  const pending = useRef<string | null>(null);
  const lastOccasion = useRef<string | null>(null);
  if (lastOccasion.current !== occasion) {
    lastOccasion.current = occasion;
    pending.current = occasion;
  }
  useEffect(() => {
    if (pending.current !== occasion || !rect) return;
    pending.current = null;
    if (isTouch && canvas && target?.kind !== 'control' && !isOnScreen(rect)) canvas.showWholeBoard();
  }, [isTouch, canvas, rect, target?.kind, occasion]);

  return rect;
}

export interface LessonHighlightProps {
  /** The rect to ring, in viewport coordinates (see useLessonTargetRect). Null draws nothing. */
  rect: Rect | null;
  /** The part of the screen to dim: the table, not the panel beside it. Default: all of it. */
  bounds?: Rect | null;
}

/**
 * A ring around what Tim is pointing at, and a dim over the rest of the
 * table. It is only paint: it takes no clicks or taps, so it never stands
 * between the learner and the thing a step allows.
 */
export default function LessonHighlight({ rect, bounds = null }: LessonHighlightProps) {
  const reducedMotion = usePrefersReducedMotion();
  if (!rect) return null;

  const area = bounds ?? { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
  return (
    <div
      data-lesson-highlight
      aria-hidden
      style={{
        position: 'fixed',
        left: area.left,
        top: area.top,
        width: area.width,
        height: area.height,
        overflow: 'hidden',
        pointerEvents: 'none',
        zIndex: HIGHLIGHT_Z,
      }}
    >
      <div
        data-lesson-ring
        style={{
          position: 'absolute',
          left: rect.left - area.left - RING_GAP,
          top: rect.top - area.top - RING_GAP,
          width: rect.width + RING_GAP * 2,
          height: rect.height + RING_GAP * 2,
          boxSizing: 'border-box',
          borderRadius: 8,
          border: '2px solid var(--gf-accent)',
          // The far spread is the dim; the near glow lifts the ring off the art.
          boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.45), 0 0 14px 2px rgba(var(--gf-accent-rgb), 0.55)',
          transition: reducedMotion
            ? undefined
            : 'left 0.16s ease-out, top 0.16s ease-out, width 0.16s ease-out, height 0.16s ease-out',
        }}
      />
    </div>
  );
}
