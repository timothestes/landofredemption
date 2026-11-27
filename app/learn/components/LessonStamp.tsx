'use client';

import type { LessonCanvasHandle } from '@/app/play/lesson/lessonCanvasHandle';
import { useFollowed } from './LessonHighlight';
import { stampLayout } from './lessonStampPlacement';
import type { Rect } from './tutorBubblePlacement';

/**
 * Over the cards; under the table's own buttons, menus and sheets, and under
 * the highlight's dim, so a stamped card dims with the rest of the table when
 * Tim points somewhere else.
 */
const STAMP_Z = 400;

export interface StampedCard {
  /** The card row's id. */
  id: string;
  /** The note on the card: the stamp's word. */
  note: string;
}

const sameRects = (a: Array<Rect | null>, b: Array<Rect | null>) =>
  a.length === b.length &&
  a.every((r, i) => {
    const o = b[i];
    if (!r || !o) return r === o;
    return (
      Math.abs(r.left - o.left) < 0.5 && Math.abs(r.top - o.top) < 0.5 &&
      Math.abs(r.width - o.width) < 0.5 && Math.abs(r.height - o.height) < 0.5
    );
  });

export interface LessonStampsProps {
  /** Every card on the table that has a note. */
  cards: StampedCard[];
  canvas: LessonCanvasHandle | null;
}

/**
 * A lesson's large print of a card's note ("NEGATED"), stamped across the
 * card. The table's own note is a pill a few pixels tall on a phone; a
 * learner has to be able to read this one at a glance. One stamp for each
 * card with a note that is drawn on the table, following the card as it
 * moves. It is only paint: it takes no clicks or taps.
 */
export default function LessonStamps({ cards, canvas }: LessonStampsProps) {
  const rects = useFollowed<Array<Rect | null>>(
    canvas,
    () =>
      cards.map((c) => {
        const r = canvas?.getCardRect(c.id) ?? null;
        // The handle answers in page coordinates; the stamp is fixed to the viewport.
        return r ? { left: r.x - window.scrollX, top: r.y - window.scrollY, width: r.width, height: r.height } : null;
      }),
    sameRects,
  );

  return (
    <>
      {cards.map((card, i) => {
        const rect = rects[i];
        if (!rect) return null;
        const text = card.note.toUpperCase();
        const plate = stampLayout(rect, text);
        return (
          <div
            key={card.id}
            data-lesson-stamp={card.note}
            aria-hidden
            style={{
              position: 'fixed',
              left: plate.left,
              top: plate.top,
              width: plate.width,
              height: plate.height,
              zIndex: STAMP_Z,
              pointerEvents: 'none',
              boxSizing: 'border-box',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
              whiteSpace: 'nowrap',
              transform: 'rotate(-8deg)',
              borderRadius: 3,
              // A dark plate, nearly solid: the letters have to read over any card art.
              background: 'rgba(24, 8, 6, 0.9)',
              border: '1.5px solid #e8a090',
              boxShadow: '0 1px 6px rgba(0, 0, 0, 0.6)',
              color: '#ffd9cf',
              fontWeight: 800,
              fontSize: plate.fontSize,
              lineHeight: 1,
              letterSpacing: '0.06em',
            }}
          >
            {text}
          </div>
        );
      })}
    </>
  );
}
