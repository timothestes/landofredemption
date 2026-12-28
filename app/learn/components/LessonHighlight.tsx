'use client';

import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useInputMode } from '@/app/shared/hooks/useInputMode';
import type { LessonCanvasHandle, LessonRect } from '@/app/play/lesson/lessonCanvasHandle';
import type { ResolvedTarget } from '../runner/lessonRunner';
import { TUTOR_BUBBLE_Z } from './TutorBubble';
import type { Rect } from './tutorBubblePlacement';

/** Just under the speech bubble, over the table and its toasts. */
const HIGHLIGHT_Z = TUTOR_BUBBLE_Z - 10;
/** Space between the thing and its ring. */
const RING_GAP = 4;
/** A control can appear or move with no signal from the canvas (a battle
 *  button mounting, a panel sliding), so rects are also re-read this often. */
const RECHECK_MS = 250;
/** A chased value is read every frame until it has been the same for this long (a glide is 200 ms). */
const CHASE_MS = 320;

const sameRect = (a: Rect | null, b: Rect | null) =>
  a === b ||
  (!!a && !!b &&
    Math.abs(a.left - b.left) < 0.5 && Math.abs(a.top - b.top) < 0.5 &&
    Math.abs(a.width - b.width) < 0.5 && Math.abs(a.height - b.height) < 0.5);

/** Two lists of rects the same, to within half a pixel each. */
export const sameRects = (a: Rect[], b: Rect[]) => a.length === b.length && a.every((r, i) => sameRect(r, b[i]));

/**
 * A value measured off the table, kept up to date: `measure` runs again
 * whenever the canvas says rects may have moved, on a window resize, and a
 * few times a second besides. `same` decides whether a new reading is news.
 *
 * With `chase`, a reading that is news is followed by one every frame until
 * the value has stopped changing: the table moves its cards with short
 * glides it sends no signal for (the battle zone opening), and something
 * drawn around a card has to keep up with it.
 */
export function useFollowed<T>(
  canvas: LessonCanvasHandle | null,
  measure: () => T,
  same: (a: T, b: T) => boolean,
  chase = false,
): T {
  const measureRef = useRef(measure);
  measureRef.current = measure;
  const sameRef = useRef(same);
  sameRef.current = same;
  const [value, setValue] = useState<T>(() => measure());

  useEffect(() => {
    let last = measureRef.current();
    let frame = 0;
    let chaseUntil = 0;
    const read = () => {
      const next = measureRef.current();
      const news = !sameRef.current(last, next);
      last = next;
      setValue((prev) => (sameRef.current(prev, next) ? prev : next));
      return news;
    };
    const everyFrame = () => {
      frame = 0;
      // Drawn in this very frame: a reading left for React to get to would be
      // painted one frame behind the card.
      let news = false;
      flushSync(() => {
        news = read();
      });
      if (news) chaseUntil = performance.now() + CHASE_MS;
      if (performance.now() < chaseUntil) frame = requestAnimationFrame(everyFrame);
    };
    /** Something may have moved: read now, and keep reading while it goes on moving. */
    const signal = () => {
      read();
      if (!chase) return;
      chaseUntil = performance.now() + CHASE_MS;
      if (!frame) frame = requestAnimationFrame(everyFrame);
    };
    const recheck = () => {
      if (read() && chase) signal();
    };
    read();
    const unsubscribe = canvas?.subscribe(signal);
    window.addEventListener('resize', signal);
    const timer = setInterval(recheck, RECHECK_MS);
    return () => {
      unsubscribe?.();
      window.removeEventListener('resize', signal);
      clearInterval(timer);
      cancelAnimationFrame(frame);
    };
  }, [canvas, chase]);

  // The effect above only re-reads on a signal. A new `measure` (a new
  // target) is read at once, so the ring never sits on the last target.
  const fresh = measure();
  const current = same(value, fresh) ? value : fresh;
  useEffect(() => {
    setValue((prev) => (sameRef.current(prev, current) ? prev : current));
  }, [current]);
  return current;
}

/** Smaller than this (CSS px, either side), a pile's card is a phone's icon, not a card. */
const MIN_PILE_RING = 28;

/** The Reserve's card when it is drawn as a card, else its whole cell. */
export function pileOrCell(pile: LessonRect | null, cell: LessonRect | null): LessonRect | null {
  return pile && pile.width >= MIN_PILE_RING && pile.height >= MIN_PILE_RING ? pile : cell ?? pile;
}

/** Where a lesson target is on screen right now, in viewport coordinates. */
export function measureLessonTarget(target: ResolvedTarget | null, canvas: LessonCanvasHandle | null): Rect | null {
  if (!target || typeof document === 'undefined') return null;
  // Not on the table: CardCloseUp draws the card and lights the part itself.
  if (target.kind === 'cardPart') return null;
  if (target.kind === 'control') {
    // On a phone the toolbar is folded to one button until opened: Priority
    // and "Your init" are not on screen, so the ring goes round the button that opens it.
    const folded = target.control === 'priority' || target.control === 'pass-initiative';
    const el =
      document.querySelector(`[data-lesson-target="${target.control}"]`) ??
      (folded ? document.querySelector('[data-lesson-target="toolbar-expand"]') : null);
    if (!el) return null;
    const box = el.getBoundingClientRect();
    return box.width > 0 && box.height > 0 ? { left: box.left, top: box.top, width: box.width, height: box.height } : null;
  }
  if (target.kind === 'windowCard') {
    // Ringed where the window shows it (the soul chooser, a deck search).
    const el = document.querySelector(`[data-lesson-card="${target.cardId}"]`);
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
  const rect =
    target.kind === 'card' ? canvas.getCardRect(target.cardId)
      : target.kind === 'battleTotals' ? canvas.getBattleTotalsRect()
      : target.kind === 'battleBanner' ? canvas.getBattleBannerRect()
      // The Reserve is ringed round its card, as a card is: a ring round its
      // whole cell lies on the cell's own frame and doesn't stand out (Tim,
      // 12/09, lesson 7, the one lesson that points at a Reserve). A phone
      // draws the pile as a small icon in its cell; a ring that small is
      // lost, so there the cell is ringed.
      : target.zone === 'reserve' ? pileOrCell(canvas.getPileCardRect('reserve', target.seat), canvas.getZoneRect('reserve', target.seat))
      : canvas.getZoneRect(target.zone, target.seat);
  // The handle answers in page coordinates; the overlay is fixed to the viewport.
  return rect
    ? { left: rect.x - window.scrollX, top: rect.y - window.scrollY, width: rect.width, height: rect.height }
    : null;
}

/** The middle of the rect is inside the window. */
export function isOnScreen(rect: Rect): boolean {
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
  // Chased: the ring is drawn round the thing, and must not trail behind it
  // while the table makes room for a battle.
  const rect = useFollowed(canvas, () => measureLessonTarget(target, canvas), sameRect, true);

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
    // A control or a card in a window is not on the board, so no pan brings it back.
    if (isTouch && canvas && target?.kind !== 'control' && target?.kind !== 'windowCard' && !isOnScreen(rect)) canvas.showWholeBoard();
  }, [isTouch, canvas, rect, target?.kind, occasion]);

  return rect;
}

/**
 * Where each of several lesson targets is on screen, followed as they move:
 * the ones that can be seen, in order. For the hint, which rings everything a
 * step would take.
 */
export function useLessonTargetRects(targets: ResolvedTarget[], canvas: LessonCanvasHandle | null): Rect[] {
  return useFollowed(
    canvas,
    () => targets.flatMap((target) => measureLessonTarget(target, canvas) ?? []),
    sameRects,
    true,
  );
}

/**
 * What Tim's balloon points at, and what it keeps off, for these rings. A lone
 * ring is pointed at. Of several (a hint's choices), none is: pointing at one
 * would pick it for the learner. He keeps off them all instead.
 */
export function ringTarget(rects: Rect[]): { target: Rect | null; avoid: Rect[] } {
  return rects.length === 1 ? { target: rects[0], avoid: [] } : { target: null, avoid: rects };
}

const overlaps = (a: Rect, b: Rect) =>
  a.left < b.left + b.width && b.left < a.left + a.width && a.top < b.top + b.height && b.top < a.top + a.height;

/**
 * Rings that overlap become one ring round them all: two fanned cards in the
 * hand would otherwise be ringed by two crossing boxes (Tim, 12/03). Rings
 * that only sit side by side stay apart. In the order of each group's first.
 */
export function mergeOverlapping(rects: Rect[]): Rect[] {
  const merged: Rect[] = [];
  for (const rect of rects) {
    let box = rect;
    for (let i = merged.length - 1; i >= 0; i--) {
      if (!overlaps(box, merged[i])) continue;
      const other = merged.splice(i, 1)[0];
      const left = Math.min(box.left, other.left);
      const top = Math.min(box.top, other.top);
      box = {
        left,
        top,
        width: Math.max(box.left + box.width, other.left + other.width) - left,
        height: Math.max(box.top + box.height, other.top + other.height) - top,
      };
    }
    merged.push(box);
  }
  return merged;
}

export interface LessonHighlightProps {
  /** The rects to ring, in viewport coordinates (see useLessonTargetRect). None draws nothing. */
  rects: Rect[];
  /**
   * Dim the rest of the table round the ring: for a line the learner only
   * reads. Never while it is their move, when they need to see what they can
   * choose from. Only with a single ring.
   */
  dim: boolean;
  /** The part of the screen to dim: the table, not the panel beside it. Default: all of it. */
  bounds?: Rect | null;
  /** Above a window over the table, for a card ringed inside it. Default: under the windows. */
  zIndex?: number;
  /** The ring's own colour. Default: the table's accent. */
  color?: string;
}

/**
 * A ring around each thing Tim is pointing at, and on a line to read, a dim
 * over the rest of the table. It is only paint: it takes no clicks or taps, so
 * it never stands between the learner and the thing a step allows.
 */
export default function LessonHighlight({ rects, dim, bounds = null, zIndex = HIGHLIGHT_Z, color }: LessonHighlightProps) {
  if (rects.length === 0) return null;

  const area = bounds ?? { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
  // The near glow lifts a ring off the art; the far spread is the dim.
  const glow = color ? `0 0 10px 1px ${color}` : '0 0 14px 2px rgba(var(--gf-accent-rgb), 0.55)';
  const shadow = dim && rects.length === 1 ? `0 0 0 9999px rgba(0, 0, 0, 0.45), ${glow}` : glow;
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
        zIndex,
      }}
    >
      {rects.map((rect, i) => (
        <div
          key={i}
          data-lesson-ring
          style={{
            position: 'absolute',
            left: rect.left - area.left - RING_GAP,
            top: rect.top - area.top - RING_GAP,
            width: rect.width + RING_GAP * 2,
            height: rect.height + RING_GAP * 2,
            boxSizing: 'border-box',
            borderRadius: 8,
            border: `2px solid ${color ?? 'var(--gf-accent)'}`,
            boxShadow: shadow,
            // No easing of its own: it is read off the thing every frame the
            // thing moves (useLessonTargetRect), and eased it would trail behind.
          }}
        />
      ))}
    </div>
  );
}
