'use client';

import type { CSSProperties } from 'react';
import type { CardPart } from '../lessons/types';
import { CARD_FACE, CARD_PARTS, CORNER_BOX, type CardArea } from './closeUpLayout';
import { TUTOR_BUBBLE_Z } from './TutorBubble';
import type { Rect } from './tutorBubblePlacement';

// The card comes up once, and after that only the light moves. Neither when
// motion is turned down.
const MOTION_CSS = `
@media (prefers-reduced-motion: no-preference) {
  [data-card-close-up] { animation: card-close-up-in 0.2s ease-out; }
  [data-card-part] { transition: left 0.22s ease-out, top 0.22s ease-out, width 0.22s ease-out, height 0.22s ease-out; }
}
@keyframes card-close-up-in { from { opacity: 0; } }
`;

export interface CardCloseUpProps {
  /** The card's image and name. */
  src: string;
  name: string;
  /** The part that is lit. */
  part: CardPart;
  /** Where the card goes (layOutCloseUp), in viewport coordinates. */
  card: Rect;
  /** The part of the screen to darken: the table, turn bar included. */
  dim: Rect;
  /** The part of it where a press does nothing: the table without its turn bar, so a lesson can still be left. */
  shield: Rect;
  /** Above a window over the table, when one is open. Default: under the speech bubble and the windows. */
  zIndex?: number;
}

const at = ({ left, top, width, height }: Rect): CSSProperties => ({ position: 'absolute', left, top, width, height });

/**
 * One card large over the table, with one part of it lit and the rest in
 * shade, while BaboonyTim explains it (a line that points at a `cardPart`).
 * The card under it on the table is out of reach until it goes.
 */
export default function CardCloseUp({ src, name, part, card, dim, shield, zIndex = TUTOR_BUBBLE_Z - 10 }: CardCloseUpProps) {
  const scale = card.width / CARD_FACE.width;
  /** Where an area of the card's image goes, inside `from`. */
  const place = (area: CardArea, from: CardArea): CSSProperties => ({
    ...at({
      left: (area.left - from.left) * scale,
      top: (area.top - from.top) * scale,
      width: area.width * scale,
      height: area.height * scale,
    }),
    borderRadius: area.radius * scale,
  });
  const lit = CARD_PARTS[part];
  /** The image cut to one of its areas, with everything in it but the lit part in shade. */
  const cut = (area: CardArea, alt: string) => (
    <div style={{ ...place(area, CARD_FACE), overflow: 'hidden' }}>
      <img
        src={src}
        alt={alt}
        draggable={false}
        style={{
          ...at({ left: -area.left * scale, top: -area.top * scale, width: 500 * scale, height: 700 * scale }),
          maxWidth: 'none',
        }}
      />
      <div data-card-part aria-hidden style={{ ...place(lit, area), boxShadow: '0 0 0 9999px rgba(var(--gf-bg-dark-rgb), 0.62)' }} />
    </div>
  );
  return (
    <div data-card-close-up={part} style={{ position: 'fixed', inset: 0, zIndex, pointerEvents: 'none' }}>
      <style>{MOTION_CSS}</style>
      <div aria-hidden style={{ ...at(dim), background: 'rgba(var(--gf-bg-dark-rgb), 0.84)' }} />
      <div
        aria-hidden
        onContextMenu={(e) => e.preventDefault()}
        style={{ ...at(shield), pointerEvents: 'auto', touchAction: 'manipulation' }}
      />
      <div data-card-close-up-card style={{ ...at(card), pointerEvents: 'auto' }}>
        {cut(CARD_FACE, name)}
        {/* Cut by itself: the image's white margin shows above the card beside it. */}
        {cut(CORNER_BOX, '')}
        {/* Not inside either cut, which would trim the ring at the card's edge. */}
        <div
          data-card-part="ring"
          aria-hidden
          style={{
            ...place(lit, CARD_FACE),
            outline: '3px solid var(--gf-text-bright)',
            boxShadow: '0 0 0 5px rgb(var(--gf-bg-dark-rgb)), 0 0 18px 6px rgba(var(--gf-accent-rgb), 0.7)',
          }}
        />
      </div>
    </div>
  );
}
